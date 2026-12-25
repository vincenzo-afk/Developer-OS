// Renders the small Markdown subset the assistant is asked to use. Output is
// React elements only, so model text can never inject HTML.
import type { ReactNode } from "react";

const INLINE =
  /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|https?:\/\/[^\s)]+)/;

function link(href: string, label: string, key: number) {
  return (
    <a key={key} href={href} target="_blank" rel="noreferrer">
      {label}
    </a>
  );
}

export function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (index % 2 === 0) return part;
    if (part.startsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`")) {
      return <code key={index}>{part.slice(1, -1)}</code>;
    }
    const named = part.match(/^\[([^\]]+)\]\((.+)\)$/);
    if (named) return link(named[2], named[1], index);
    const [, url, tail] = part.match(/^(.*?)([.,;:!?]*)$/)!;
    return [link(url, url, index), tail];
  });
}

type Block =
  | { kind: "p" | "h" | "code"; text: string }
  | { kind: "ul" | "ol"; items: string[] };

export function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  let code: string[] | null = null;
  let fresh = true;
  for (const line of source.split(/\r?\n/)) {
    const last = blocks[blocks.length - 1];
    if (line.trimStart().startsWith("```")) {
      if (code) {
        blocks.push({ kind: "code", text: code.join("\n") });
        code = null;
      } else code = [];
      fresh = true;
    } else if (code) code.push(line);
    else if (!line.trim()) fresh = true;
    else {
      const heading = line.match(/^#{1,6}\s+(.*)/);
      const item = line.match(/^\s*(?:([-*])|\d+[.)])\s+(.*)/);
      if (heading) blocks.push({ kind: "h", text: heading[1] });
      else if (item) {
        const kind = item[1] ? "ul" : "ol";
        if (last?.kind === kind) last.items.push(item[2]);
        else blocks.push({ kind, items: [item[2]] });
      } else if (!fresh && last && "items" in last) {
        last.items[last.items.length - 1] += ` ${line.trim()}`;
      } else if (!fresh && last?.kind === "p") last.text += ` ${line.trim()}`;
      else blocks.push({ kind: "p", text: line.trim() });
      fresh = Boolean(heading);
    }
  }
  if (code) blocks.push({ kind: "code", text: code.join("\n") });
  return blocks;
}

export function Markdown({ text }: { text: string }) {
  return (
    <>
      {parseBlocks(text).map((block, index) => {
        if ("items" in block) {
          const List = block.kind;
          return (
            <List key={index}>
              {block.items.map((item, at) => (
                <li key={at}>{inline(item)}</li>
              ))}
            </List>
          );
        }
        if (block.kind === "h")
          return <h3 key={index}>{inline(block.text)}</h3>;
        if (block.kind === "code") return <pre key={index}>{block.text}</pre>;
        return <p key={index}>{inline(block.text)}</p>;
      })}
    </>
  );
}
