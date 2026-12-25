import { profile, repos } from "@/data/portfolio";

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Turns address-bar text into a URL, falling back to a web search. */
export function toAddress(value: string) {
  const text = value.trim();
  if (!text) return "";
  if (/^https?:\/\//i.test(text)) return text;
  if (/^[\w-]+(\.[\w-]+)+(\/|\?|#|$)/.test(text)) return `https://${text}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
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

/** The address to load in an iframe, or null when the site must open outside. */
export function embedFor(
  url: string,
  ownHost = typeof window === "undefined" ? "" : window.location.hostname
) {
  const video = url.match(
    /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,})/i
  );
  if (video) return `https://www.youtube-nocookie.com/embed/${video[1]}`;
  const host = hostOf(url);
  return url.startsWith("https://") && demoHosts.has(host) && host !== ownHost
    ? url
    : null;
}
