// Turns a command line into data. Nothing here runs anything.

/** Part of a word. Quoted parts are never expanded into file names. */
export type Part =
  | { kind: "text"; text: string; quoted: boolean }
  | { kind: "variable"; name: string }
  | { kind: "command"; source: string };
export type Word = Part[];
export type Redirect = { to: ">" | ">>" | "<" | "2>"; target: Word };
export type Stage = { words: Word[]; redirects: Redirect[] };
/** `when` says how the previous command must have ended for this one to run. */
export type Pipeline = { when: "always" | "ok" | "failed"; stages: Stage[] };

const NAME = /^(?:[A-Za-z_]\w*|\?|\$)/;

export function parseLine(line: string): Pipeline[] {
  const pipelines: Pipeline[] = [
    { when: "always", stages: [{ words: [], redirects: [] }] },
  ];
  let word: Word | null = null;
  let redirect: Redirect["to"] | null = null;
  const pipeline = () => pipelines[pipelines.length - 1];
  const stage = () => pipeline().stages[pipeline().stages.length - 1];
  const isEmpty = (item: Stage) => !item.words.length && !item.redirects.length;

  const add = (text: string, quoted: boolean) => {
    word ??= [];
    const last = word.at(-1);
    if (last?.kind === "text" && last.quoted === quoted) last.text += text;
    else word.push({ kind: "text", text, quoted });
  };
  const endWord = () => {
    if (!word) return;
    if (redirect) stage().redirects.push({ to: redirect, target: word });
    else stage().words.push(word);
    word = null;
    redirect = null;
  };
  const endStage = (operator: string) => {
    endWord();
    if (redirect || isEmpty(stage())) {
      throw new Error(`parse error near \`${operator}'`);
    }
  };
  /** Reads $NAME, ${NAME} or $(command) at `at`. Returns the next position. */
  const expansion = (at: number, quoted: boolean) => {
    word ??= [];
    if (line[at + 1] === "(") {
      let depth = 1;
      let end = at + 2;
      for (; end < line.length && depth; end += 1) {
        if (line[end] === "(") depth += 1;
        else if (line[end] === ")") depth -= 1;
      }
      if (depth) throw new Error("parse error: missing )");
      word.push({ kind: "command", source: line.slice(at + 2, end - 1) });
      return end;
    }
    const braced = line[at + 1] === "{";
    const name = NAME.exec(line.slice(at + (braced ? 2 : 1)))?.[0];
    if (!name) {
      add("$", quoted);
      return at + 1;
    }
    word.push({ kind: "variable", name });
    const end = at + (braced ? 2 : 1) + name.length;
    if (braced && line[end] !== "}") throw new Error("bad substitution");
    return braced ? end + 1 : end;
  };

  let at = 0;
  while (at < line.length) {
    const char = line[at];
    const pair = line.slice(at, at + 2);
    if (char === "'") {
      const end = line.indexOf("'", at + 1);
      if (end < 0) throw new Error("unmatched '");
      add(line.slice(at + 1, end), true);
      at = end + 1;
    } else if (char === '"') {
      add("", true);
      at += 1;
      while (line[at] !== '"') {
        if (at >= line.length) throw new Error('unmatched "');
        if (line[at] === "\\" && /["\\$]/.test(line[at + 1] ?? "")) {
          add(line[at + 1], true);
          at += 2;
        } else if (line[at] === "$") at = expansion(at, true);
        else {
          add(line[at], true);
          at += 1;
        }
      }
      at += 1;
    } else if (char === "\\") {
      add(line[at + 1] ?? "", true);
      at += 2;
    } else if (char === "$") at = expansion(at, false);
    else if (char === "#" && !word) break;
    else if (/\s/.test(char)) {
      endWord();
      at += 1;
    } else if (pair === "&&" || pair === "||") {
      endStage(pair);
      pipelines.push({
        when: pair === "&&" ? "ok" : "failed",
        stages: [{ words: [], redirects: [] }],
      });
      at += 2;
    } else if (char === ";" || char === "&") {
      endStage(char);
      pipelines.push({
        when: "always",
        stages: [{ words: [], redirects: [] }],
      });
      at += 1;
    } else if (char === "|") {
      endStage("|");
      pipeline().stages.push({ words: [], redirects: [] });
      at += 1;
    } else if (char === ">" || char === "<" || (pair === "2>" && !word)) {
      endWord();
      if (redirect) throw new Error(`parse error near \`${char}'`);
      redirect =
        pair === "2>" ? "2>" : pair === ">>" ? ">>" : (char as ">" | "<");
      at += redirect.length;
      // "2>&1": both streams already share one screen here.
      if (redirect === "2>" && line.startsWith("&1", at)) {
        redirect = null;
        at += 2;
      }
    } else {
      add(char, false);
      at += 1;
    }
  }
  endWord();
  if (redirect) throw new Error("parse error near `\\n'");
  if (isEmpty(stage())) {
    const last = pipeline();
    if (last.stages.length > 1 || last.when !== "always") {
      throw new Error("parse error near `\\n'");
    }
    pipelines.pop();
  }
  return pipelines;
}

/** Turns a file pattern such as *.md into an expression. */
export const globToRegExp = (pattern: string) =>
  new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*+/g, ".*")
      .replace(/\?/g, ".")}$`
  );
