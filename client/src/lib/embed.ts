import { profile, repos } from "@/data/portfolio";

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Turns address-bar text into a URL, falling back to a web search.
 * Bing is used because it is the search engine that allows framing.
 */
export function toAddress(value: string) {
  const text = value.trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+(\.[\w-]+)+(\/|\?|#|$)/.test(text)) return `https://${text}`;
  return `https://www.bing.com/search?q=${encodeURIComponent(text)}`;
}

// Developer-OS itself is excluded: it would nest, and on production it shares
// this page's origin, which would defeat the iframe sandbox.
const demoHosts = new Set(
  [
    profile.portfolio,
    ...repos
      .filter(repo => repo.name !== "Developer-OS")
      .map(repo => repo.homepage ?? ""),
  ]
    .filter(Boolean)
    .map(hostOf)
);

const VIDEO =
  /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i;

/** A frame address for pages known to allow it, without asking the server. */
export function knownFrame(url: string) {
  const video = VIDEO.exec(url);
  if (video) return `https://www.youtube-nocookie.com/embed/${video[1]}`;
  return url.startsWith("https://www.bing.com/search?") ? url : null;
}

/** This site's own pages would nest, and escape the frame's sandbox. */
export const isOwnPage = (
  url: string,
  ownHost = typeof window === "undefined" ? "" : window.location.hostname
) => hostOf(url) === hostOf(`https://${ownHost}`);

export type View =
  | { kind: "home" }
  | { kind: "own" }
  | { kind: "loading" }
  | { kind: "frame" }
  | { kind: "read" }
  | { kind: "failed"; reason: string };

/** Decides how to show an address, given what the server learnt about it. */
export function viewFor(
  url: string,
  page: { url: string; embeddable: boolean } | undefined,
  error: { message: string; fromServer: boolean } | null,
  ownHost?: string
): View {
  if (!url) return { kind: "home" };
  if (isOwnPage(page?.url ?? url, ownHost)) return { kind: "own" };
  if (knownFrame(url)) return { kind: "frame" };
  if (page) return { kind: page.embeddable ? "frame" : "read" };
  if (!error) return { kind: "loading" };
  if (error.fromServer) return { kind: "failed", reason: error.message };
  return demoHosts.has(hostOf(url)) && url.startsWith("https://")
    ? { kind: "frame" }
    : { kind: "failed", reason: "The page reader could not be reached." };
}
