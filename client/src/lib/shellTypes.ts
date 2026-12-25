import type { GitHubTotals } from "@/data/portfolio";
import type { Config } from "./config";
import { lookup, resolvePath } from "./vfs";

export type Tone = "accent" | "good" | "warn" | "bad" | "dim" | "dir" | "bold";
export type Segment = string | { tone: Tone; text: string };
export type Line = Segment[];

/** Full-screen programs that take over the terminal until they quit. */
export type Program =
  | { kind: "nano"; path: string }
  | { kind: "top" }
  | { kind: "pager"; title: string; lines: Line[] };

export type Effect =
  | { type: "clear" }
  | { type: "exit" }
  | { type: "openApp"; app: string; target?: string }
  | { type: "openUrl"; url: string }
  | { type: "config"; changes: Partial<Config> }
  | { type: "preset"; id: string }
  | { type: "resetConfig" }
  | { type: "undercover" }
  | { type: "notify"; title: string; body: string }
  | { type: "program"; program: Program }
  | { type: "closeWindow"; id: string }
  | { type: "power"; action: "logout" | "restart" | "off" };

export type Process = {
  pid: number;
  user: string;
  command: string;
  /** When it started, in milliseconds since the epoch. */
  since: number;
  /** Present for app windows, which can be killed. */
  windowId?: string;
};

/** State that lasts as long as one terminal. */
export type Session = {
  env: Record<string, string>;
  aliases: Record<string, string>;
  lastOk: boolean;
  /** Set by sudo su until exit. */
  root: boolean;
};

export type ShellContext = {
  cwd: string;
  history: string[];
  config: Config;
  totals: GitHubTotals;
  totalsSource: "live" | "snapshot";
  /** App ids and titles that can be launched by name. */
  apps: { id: string; title: string; command: string }[];
  processes?: Process[];
  session?: Session;
  /** Fetches a page through the server. Missing when there is no server. */
  fetchPage?: (url: string) => Promise<{
    url: string;
    status: number;
    statusText: string;
    headers: [string, string][];
    body: string;
  }>;
  now: Date;
  /** Milliseconds since the desktop session started. */
  uptime: number;
};

export type ShellResult = {
  /** Everything shown, in order. */
  lines: Line[];
  /** The same without error messages. */
  stdout: Line[];
  cwd: string;
  effects: Effect[];
  ok: boolean;
};

export type Input = {
  args: string[];
  flags: Set<string>;
  /** Every argument as typed, including flags. */
  raw: string[];
  stdin: string[] | null;
  piped: boolean;
  root: boolean;
  context: ShellContext;
  /** Prints a line now, for commands that take time. */
  emit: (line: Line) => void;
  signal: AbortSignal;
};
export type Output = {
  lines?: Line[];
  effects?: Effect[];
  cwd?: string;
  ok?: boolean;
  /** The lines are an error message, so pipes and redirects skip them. */
  error?: boolean;
};
export type Command = {
  usage: string;
  about: string;
  group: "files" | "portfolio" | "desktop" | "system" | "network";
  /** Takes its arguments literally instead of reading -x as a flag. */
  literal?: boolean;
  run: (input: Input) => Output | Promise<Output>;
};

export const tone = (name: Tone, text: string): Segment => ({
  tone: name,
  text,
});
export const plain = (line: Line) =>
  line
    .map(segment => (typeof segment === "string" ? segment : segment.text))
    .join("");
export const text = (value: string): Line[] =>
  value.split("\n").map(line => [line]);
export const fail = (message: string): Output => ({
  lines: [[tone("bad", message)]],
  ok: false,
  error: true,
});
export const row = (label: string, value: string, width = 14): Line => [
  tone("accent", label.padEnd(width)),
  value,
];

/** A file's lines. The newline that ends a file does not start another line. */
export const linesOf = (content: string) =>
  content ? content.replace(/\n$/, "").split("\n") : [];

export function readInput(
  name: string,
  { args, stdin, context }: Pick<Input, "args" | "stdin" | "context">,
  from = 0
): { lines: string[] } | { error: string } {
  const files = args.slice(from);
  if (!files.length) {
    return stdin ? { lines: stdin } : { error: `${name}: missing file` };
  }
  const lines: string[] = [];
  for (const path of files) {
    const node = lookup(resolvePath(context.cwd, path));
    if (!node) return { error: `${name}: ${path}: No such file or directory` };
    if (node.type === "dir") {
      return { error: `${name}: ${path}: Is a directory` };
    }
    lines.push(...linesOf(node.content));
  }
  return { lines };
}

export const filterLines =
  (name: string, change: (lines: string[]) => string[]) =>
  (input: Input): Output => {
    const source = readInput(name, input);
    return "error" in source
      ? fail(source.error)
      : { lines: change(source.lines).map(line => [line]) };
  };
