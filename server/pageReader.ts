import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http, { type IncomingMessage } from "node:http";
import https from "node:https";
import { BlockList, isIP } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { Readability } from "@mozilla/readability";
import { parseHTML } from "linkedom";
import type { OpenedPage, PageNode, RawPage } from "../shared/page.js";

// Visitors choose these addresses, so the server must never be talked into
// reaching its own network. Addresses are checked at connection time, which
// also covers redirects and DNS answers that change between lookups.
const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(network, prefix, "ipv4");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
// Ranges inside 2000::/3 that are reserved or can carry an IPv4 address.
for (const [network, prefix] of [["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20]] as const)
  blocked.addSubnet(network, prefix, "ipv6");

export function isPublicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !blocked.check(address, "ipv4");
  if (family === 6) return globalV6.check(address, "ipv6") && !blocked.check(address, "ipv6");
  return false;
}

export class PageError extends Error {}

export function parsePublicUrl(value: string) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PageError("That is not a valid address.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new PageError("Only http and https addresses can be opened.");
  if (url.port || url.username || url.password) throw new PageError("Addresses with a custom port or a login are not supported.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".")) throw new PageError("That address is not on the public internet.");
  return url;
}

type Lookup = NonNullable<http.RequestOptions["lookup"]>;
const publicLookup: Lookup = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, result) => {
    if (error) return callback(error, "", 0);
    // Only addresses that pass the check are ever handed to the socket.
    const addresses = (result as LookupAddress[]).filter((item) => isPublicAddress(item.address));
    if (!addresses.length) {
      return callback(new PageError("That address is not on the public internet."), "", 0);
    }
    if (options.all) return callback(null, addresses);
    callback(null, addresses[0].address, addresses[0].family);
  });
};

const MAX_BYTES = 2_000_000;
const TIMEOUT_MS = 9_000;
const MAX_REDIRECTS = 5;

function request(url: URL, signal: AbortSignal) {
  return new Promise<IncomingMessage>((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    client
      .get(url, {
        lookup: publicLookup,
        signal,
        // A pooled socket would skip the lookup check above.
        agent: false,
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; ReaderView/1.0)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5",
          "Accept-Language": "en",
          "Accept-Encoding": "gzip, br",
        },
      }, resolve)
      .on("error", reject);
  });
}

async function readBody(response: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of response as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BYTES) throw new PageError("That page is too large to open here.");
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks);
  const limit = { maxOutputLength: MAX_BYTES * 3 };
  const encoding = response.headers["content-encoding"];
  const plain = encoding === "gzip" ? gunzipSync(data, limit) : encoding === "br" ? brotliDecompressSync(data, limit) : encoding === "deflate" ? inflateSync(data, limit) : data;
  const charset = /charset=["']?([\w-]+)/i.exec(response.headers["content-type"] ?? "")?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(plain);
  } catch {
    return plain.toString("utf8");
  }
}

async function download(address: string) {
  let url = parsePublicUrl(address);
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const response = await request(url, signal);
      const { statusCode = 0, headers } = response;
      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        response.destroy();
        url = parsePublicUrl(new URL(headers.location, url).toString());
        continue;
      }
      const type = headers["content-type"] ?? "";
      const readable = !type || /text\/|json|xml|javascript/i.test(type);
      if (!readable) response.destroy();
      return { url, response, type, body: readable ? await readBody(response) : "" };
    }
  } catch (error) {
    if (error instanceof PageError) throw error;
    if (signal.aborted) throw new PageError("The site took too long to answer.");
    const code = (error as NodeJS.ErrnoException).code;
    throw new PageError(code === "ENOTFOUND" ? "No site was found at that address." : "The site could not be reached.");
  }
  throw new PageError("The site redirected too many times.");
}

/** Browsers ignore X-Frame-Options when a frame-ancestors policy is present. */
export function allowsFraming(frameOptions: string | undefined, policy: string | string[] | undefined) {
  const ancestors = [policy ?? []].flat().flatMap((value) => value.split(","))
    .flatMap((value) => /(?:^|;)\s*frame-ancestors\s+([^;]+)/i.exec(value)?.[1] ?? []);
  if (ancestors.length) return ancestors.every((value) => value.trim().split(/\s+/).some((source) => source === "*" || source === "https:"));
  return !/deny|sameorigin/i.test(frameOptions ?? "");
}

const KEEP = new Set(["h1", "h2", "h3", "h4", "p", "ul", "ol", "li", "blockquote", "pre", "code", "strong", "em", "br", "hr", "table", "tr", "td", "th", "a", "img"]);
const RENAME: Record<string, string> = { b: "strong", i: "em", h5: "h4", h6: "h4", kbd: "code", samp: "code", dt: "p", dd: "p" };
const DROP = new Set(["script", "style", "noscript", "template", "svg", "iframe", "form", "button", "input", "select", "textarea", "object", "embed", "canvas", "video", "audio", "head", "dialog"]);
const MAX_NODES = 5_000;

function webUrl(value: string | null, base: URL) {
  if (!value) return undefined;
  try {
    const url = new URL(value, base);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** Copies known tags, link targets and image sources. Nothing else survives. */
export function simplify(root: Node, base: URL): PageNode[] {
  let count = 0;
  const walk = (parent: Node, depth: number): PageNode[] =>
    Array.from(parent.childNodes).flatMap((node): PageNode[] => {
      if (count >= MAX_NODES || depth > 60) return [];
      count += 1;
      if (node.nodeType === 3) return node.textContent ? [node.textContent] : [];
      if (node.nodeType !== 1) return [];
      const element = node as Element;
      const name = element.tagName.toLowerCase();
      if (DROP.has(name) || element.getAttribute("aria-hidden") === "true" || element.hasAttribute("hidden")) return [];
      const tag = RENAME[name] ?? name;
      if (tag === "img") {
        const src = webUrl(element.getAttribute("src"), base);
        return src?.startsWith("https:") ? [{ tag, src, alt: element.getAttribute("alt") ?? "", children: [] }] : [];
      }
      const children = walk(element, depth + 1);
      if (tag === "br" || tag === "hr") return [{ tag, children: [] }];
      if (!children.some((child) => typeof child !== "string" || child.trim())) return children.length ? [" "] : [];
      if (tag === "a") {
        const href = webUrl(element.getAttribute("href"), base);
        return href ? [{ tag, href, children }] : children;
      }
      if (KEEP.has(tag)) return [{ tag, children }];
      return /^(div|section|article|main|header|footer|nav|figure|figcaption|aside|dl|address)$/.test(tag) ? [{ tag: "div", children }] : children;
    });
  return walk(root, 0);
}

export function readPage(html: string, url: URL): { title: string; content: PageNode[] } {
  const { document } = parseHTML(html);
  const title = document.querySelector("title")?.textContent?.trim().slice(0, 200) || url.hostname;
  if (!document.body) return { title, content: [] };
  const everything = simplify(document.body, url);
  const article = new Readability(document as unknown as Document, { serializer: (node) => node as unknown as Node, charThreshold: 400 }).parse();
  return { title, content: article?.content ? simplify(article.content, url) : everything };
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " };
function titleOf(body: string) {
  const raw = /<title[^>]*>([^<]{1,200})/i.exec(body)?.[1] ?? "";
  return raw.replace(/&(?:#(\d{1,6})|#x([\da-f]{1,5})|(\w+));/gi, (all, decimal, hex, name) =>
    name ? ENTITIES[name] ?? all : String.fromCodePoint(Math.min(0x10ffff, decimal ? Number(decimal) : parseInt(hex, 16)))).trim();
}

export async function openPage(address: string): Promise<OpenedPage> {
  const { url, response, type, body } = await download(address);
  const embeddable = url.protocol === "https:" && (response.statusCode ?? 500) < 400 &&
    allowsFraming([response.headers["x-frame-options"] ?? []].flat().join(","), response.headers["content-security-policy"]);
  if (embeddable) return { url: url.toString(), title: titleOf(body) || url.hostname, embeddable, content: [] };
  const page = /html|xml/i.test(type) ? readPage(body, url) : { title: url.pathname.split("/").pop() || url.hostname, content: body ? [{ tag: "pre", children: [body.slice(0, 200_000)] }] : [] };
  return { url: url.toString(), embeddable, ...page };
}

export async function fetchRaw(address: string): Promise<RawPage> {
  const { url, response, body } = await download(address);
  return {
    url: url.toString(),
    status: response.statusCode ?? 0,
    statusText: response.statusMessage ?? "",
    headers: Object.entries(response.headers).filter(([name]) => name !== "set-cookie").map(([name, value]) => [name, String(value)]),
    body: body.slice(0, 200_000),
  };
}
