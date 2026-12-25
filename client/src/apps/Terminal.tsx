import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  applyPreset,
  resetConfig,
  setConfig,
  toggleUndercover,
  useConfig,
} from "@/lib/config";
import { notify } from "@/lib/notifications";
import {
  complete,
  isCommand,
  neofetch,
  newSession,
  promptPath,
  runShell,
  type Effect,
  type Line,
  type Program,
  type ShellContext,
} from "@/lib/shell";
import { trpc } from "@/lib/trpc";
import { HOME, lookup } from "@/lib/vfs";
import { useDesktop } from "@/desktop/context";
import { appIds, apps, isAppId, type AppProps } from "@/desktop/registry";
import { MenuBar } from "@/desktop/ui";
import { TerminalProgram } from "./TerminalPrograms";

type Entry =
  | { kind: "output"; lines: Line[] }
  | { kind: "input"; cwd: string; text: string; ok: boolean; root: boolean };

const shellApps = appIds.map(id => ({
  id,
  title: apps[id].title,
  command: apps[id].command,
}));
const suggestions = ["help", "projects", "missions", "preset", "sudo hire-me"];
const MAX_ENTRIES = 200;
const MAX_LINES = 3000;

const HISTORY_KEY = "developer-os-history";
const MAX_HISTORY = 200;

function readHistory(): string[] {
  try {
    const saved: unknown = JSON.parse(
      localStorage.getItem(HISTORY_KEY) ?? "[]"
    );
    return Array.isArray(saved)
      ? saved.filter(item => typeof item === "string").slice(-MAX_HISTORY)
      : [];
  } catch {
    return [];
  }
}

/** Colours a line the way zsh-syntax-highlighting does. */
function highlight(line: string, known: (name: string) => boolean) {
  const pattern = /\s+|'[^']*'?|"[^"]*"?|\|\||&&|>>|[|;<>&]|[^\s|;&<>'"]+/g;
  let first = true;
  return Array.from(line.matchAll(pattern), ([text]) => {
    let style = "";
    if (/^(\|\|?|&&?|;)$/.test(text)) {
      first = true;
      style = "t-operator";
    } else if (/^[<>]/.test(text)) style = "t-operator";
    else if (/^['"]/.test(text)) style = "t-warn";
    else if (text.trim()) {
      if (first && !/^\w+=/.test(text)) {
        style = known(text) ? "t-good" : "t-unknown";
        first = text === "sudo";
      } else if (text.startsWith("-")) style = "t-good";
      else if (/[*?]/.test(text)) style = "t-operator";
    }
    return { text, style };
  });
}

/** The command being typed, its cursor, and the rest of a suggestion. */
function Typed({
  parts,
  caret,
  ghost,
}: {
  parts: { text: string; style: string }[];
  caret: number;
  ghost: string;
}) {
  let at = 0;
  let drawn = false;
  const pieces = parts.map(({ text, style }, index) => {
    const local = caret - at;
    at += text.length;
    if (local < 0 || local >= text.length) {
      return (
        <span key={index} className={style}>
          {text}
        </span>
      );
    }
    drawn = true;
    return (
      <span key={index} className={style}>
        {text.slice(0, local)}
        <i>{text[local]}</i>
        {text.slice(local + 1)}
      </span>
    );
  });
  return (
    <span className="terminal-typed" aria-hidden="true">
      {pieces}
      {!drawn && <i>{ghost[0]}</i>}
      <span className="t-ghost">{ghost.slice(1)}</span>
    </span>
  );
}

function Prompt({
  cwd,
  ok = true,
  root = false,
}: {
  cwd: string;
  ok?: boolean;
  root?: boolean;
}) {
  const { prompt } = useConfig();
  const path = promptPath(cwd);
  if (prompt === "minimal") {
    return (
      <span className="prompt">
        <b className={ok ? "t-accent" : "t-bad"}>❯</b>{" "}
      </span>
    );
  }
  if (prompt === "oneline" && !root) {
    return (
      <span className="prompt">
        <b className="t-user">bharani@kali</b>:<b className="t-dir">{path}</b>
        ${" "}
      </span>
    );
  }
  if (prompt === "root" || (prompt === "oneline" && root)) {
    return (
      <span className="prompt">
        <b className="t-bad">root@kali</b>:<b className="t-dir">{path}</b>#{" "}
      </span>
    );
  }
  const frame = root ? "t-user" : "t-frame";
  const user = root ? "t-bad" : "t-user";
  return (
    <span className="prompt">
      <span className={frame}>┌──(</span>
      <b className={user}>{root ? "root" : "bharani"}㉿kali</b>
      <span className={frame}>)-[</span>
      <b>{path}</b>
      <span className={frame}>]</span>
      {"\n"}
      <span className={frame}>└─</span>
      <b className={ok ? user : "t-bad"}>{root ? "#" : "$"}</b>{" "}
    </span>
  );
}

const LINK = /(https?:\/\/[^\s)]+)/;

function OutputLine({ line }: { line: Line }) {
  const { openUrl } = useDesktop();
  if (!line.length) return <div>{"\u00a0"}</div>;
  return (
    <div>
      {line.map((segment, index) => {
        const text = typeof segment === "string" ? segment : segment.text;
        const className =
          typeof segment === "string" ? undefined : `t-${segment.tone}`;
        return (
          <span key={index} className={className}>
            {text.split(LINK).map((part, at) =>
              at % 2 ? (
                <button
                  key={at}
                  className="t-link"
                  onClick={() => openUrl(part)}
                >
                  {part}
                </button>
              ) : (
                part || (line.length === 1 ? "\u00a0" : "")
              )
            )}
          </span>
        );
      })}
    </div>
  );
}

export default function Terminal({ win, active }: AppProps) {
  const config = useConfig();
  const desktop = useDesktop();
  const { openApp, openUrl, closeWindow, github, startedAt } = desktop;
  const utils = trpc.useUtils();
  const [cwd, setCwd] = useState(() =>
    win.target && lookup(win.target)?.type === "dir" ? win.target : HOME
  );
  const [input, setInput] = useState("");
  const [caret, setCaret] = useState(0);
  const [ok, setOk] = useState(true);
  const [history, setHistory] = useState(readHistory);
  const [recall, setRecall] = useState<number | null>(null);
  const [program, setProgram] = useState<Program | null>(null);
  const [running, setRunning] = useState<AbortController | null>(null);
  const [session] = useState(newSession);
  /** Kept because opening a menu can clear the real selection. */
  const selection = useRef("");
  const pending = useRef<Line[]>([]);
  const field = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);

  const context = (): ShellContext => ({
    cwd,
    history,
    config,
    totals: github.totals,
    totalsSource: github.source,
    apps: shellApps,
    processes: desktop.processes,
    session,
    fetchPage: url => utils.page.raw.fetch({ url }, { retry: false }),
    now: new Date(),
    uptime: Date.now() - startedAt,
  });
  const known = context();
  const suggestion =
    input && caret === input.length && !running
      ? (history.findLast(item => item.startsWith(input)) ?? "")
      : "";
  const ghost = suggestion.slice(input.length);
  const { setTitle } = desktop;
  const user = session.root ? "root" : "bharani";
  useEffect(
    () => setTitle(win.id, `${user}@kali: ${promptPath(cwd)}`),
    [setTitle, win.id, user, cwd]
  );
  const [entries, setEntries] = useState<Entry[]>(() => [
    {
      kind: "output",
      lines: [
        ...(config.greeting ? [...neofetch(context()), []] : []),
        ["Type ", { tone: "accent", text: "help" }, " to see what works here."],
        [],
      ],
    },
  ]);

  useEffect(() => {
    if (active) field.current?.focus({ preventScroll: true });
  }, [active, program]);
  useEffect(() => {
    screen.current?.scrollTo(0, screen.current.scrollHeight);
  }, [entries, program]);
  // The real caret follows the drawn one, except while text is selected.
  useLayoutEffect(() => {
    const element = field.current;
    if (element && element.selectionStart === element.selectionEnd) {
      element.setSelectionRange(caret, caret);
    }
  }, [input, caret]);
  // Closing the window stops whatever it was running.
  useEffect(() => () => running?.abort(), [running]);

  const type = (value: string, at = value.length) => {
    setInput(value);
    setCaret(at);
  };
  /** Collects lines printed in the same moment into one update. */
  const print = (lines: Line[]) => {
    if (!pending.current.length) {
      queueMicrotask(() => {
        const added = pending.current;
        pending.current = [];
        if (!added.length) return;
        setEntries(current => {
          const last = current.at(-1);
          const before = last?.kind === "output" ? last.lines : [];
          return [
            ...(last?.kind === "output" ? current.slice(0, -1) : current),
            {
              kind: "output",
              lines: [...before, ...added].slice(-MAX_LINES),
            },
          ];
        });
      });
    }
    for (const line of lines) pending.current.push(line);
  };
  const apply = (effect: Effect) => {
    switch (effect.type) {
      case "clear":
        pending.current = [];
        setEntries([]);
        break;
      case "exit":
        closeWindow(win.id);
        break;
      case "openApp":
        if (isAppId(effect.app)) {
          openApp(effect.app, {
            target: effect.target,
            fresh: effect.app === "terminal" || effect.app === "editor",
          });
        }
        break;
      case "openUrl":
        openUrl(effect.url);
        break;
      case "config":
        setConfig(effect.changes);
        break;
      case "preset":
        applyPreset(effect.id);
        break;
      case "resetConfig":
        resetConfig();
        break;
      case "undercover":
        toggleUndercover();
        break;
      case "notify":
        notify(effect.title, effect.body);
        break;
      case "program":
        setProgram(effect.program);
        break;
      case "closeWindow":
        closeWindow(effect.id, true);
        break;
      case "power":
        desktop.power(effect.action);
        break;
    }
  };

  const execute = async (text: string) => {
    if (running) return;
    const command = text.trim().replace(/!!/g, () => history.at(-1) ?? "!!");
    const nextHistory =
      command && command !== history.at(-1)
        ? [...history, command].slice(-MAX_HISTORY)
        : history;
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(nextHistory));
    } catch {
      // History then lasts for this visit only.
    }
    const controller = new AbortController();
    setEntries(current => [
      ...current.slice(-MAX_ENTRIES),
      { kind: "input", cwd, text: command, ok, root: session.root },
    ]);
    setHistory(nextHistory);
    setRecall(null);
    type("");
    setRunning(controller);
    try {
      const result = await runShell(
        command,
        { ...context(), history: nextHistory },
        { print, effect: apply, signal: controller.signal }
      );
      setCwd(result.cwd);
      setOk(result.ok && !controller.signal.aborted);
    } catch (error) {
      print([[{ tone: "bad", text: `zsh: ${(error as Error).message}` }]]);
      setOk(false);
    } finally {
      setRunning(null);
    }
  };

  const togglePrompt = () =>
    setConfig({ prompt: config.prompt === "kali" ? "oneline" : "kali" });
  const zoom = (step: number) =>
    setConfig({ termSize: Math.max(11, Math.min(22, config.termSize + step)) });
  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).replace(/\n/g, " ");
      type(
        input.slice(0, caret) + text + input.slice(caret),
        caret + text.length
      );
    } catch {
      notify("Paste is blocked", "Press Ctrl+V in the terminal instead.");
    }
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (event.ctrlKey && key === "c") {
      if (window.getSelection()?.toString()) return;
      event.preventDefault();
      if (running) {
        running.abort();
        print([["^C"]]);
      } else {
        setEntries([
          ...entries,
          { kind: "input", cwd, text: `${input}^C`, ok, root: session.root },
        ]);
        type("");
      }
    } else if (running) {
      if (event.key === "Enter" || event.key === "Tab") event.preventDefault();
    } else if (event.key === "Enter") {
      event.preventDefault();
      void execute(input);
    } else if (event.key === "Tab" && !event.shiftKey && input) {
      event.preventDefault();
      const result = complete(input.slice(0, caret), context());
      type(result.line + input.slice(caret), result.line.length);
      if (result.options.length) {
        setEntries([
          ...entries,
          { kind: "input", cwd, text: input, ok, root: session.root },
          { kind: "output", lines: [[result.options.join("  ")]] },
        ]);
      }
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      if (!history.length) return;
      const from = recall ?? history.length;
      const to = Math.max(0, from + (event.key === "ArrowUp" ? -1 : 1));
      setRecall(to >= history.length ? null : to);
      type(history[to] ?? "");
    } else if (
      ghost &&
      (event.key === "ArrowRight" ||
        event.key === "End" ||
        (event.ctrlKey && key === "e"))
    ) {
      event.preventDefault();
      type(suggestion);
    } else if (event.ctrlKey && key === "p") {
      event.preventDefault();
      togglePrompt();
    } else if (event.ctrlKey && !event.altKey && "adekluw".includes(key)) {
      event.preventDefault();
      const before = input.slice(0, caret);
      const after = input.slice(caret);
      if (key === "a") setCaret(0);
      else if (key === "e") setCaret(input.length);
      else if (key === "k") type(before);
      else if (key === "u") type(after, 0);
      else if (key === "l") setEntries([]);
      else if (key === "w") {
        const kept = before.replace(/\S+\s*$/, "");
        type(kept + after, kept.length);
      } else if (!input) closeWindow(win.id);
      else type(before + after.slice(1), caret);
    }
  };

  if (program) {
    return (
      <div className="terminal">
        <TerminalProgram
          program={program}
          renderLine={(line, key) => <OutputLine key={key} line={line} />}
          onQuit={() => setProgram(null)}
        />
      </div>
    );
  }
  return (
    <div className="terminal">
      <MenuBar
        menus={[
          [
            "File",
            [
              {
                label: "New window",
                run: () => openApp("terminal", { fresh: true, target: cwd }),
              },
              {
                label: "Open folder",
                run: () => openApp("files", { target: cwd }),
              },
              "separator",
              { label: "Close window", run: () => closeWindow(win.id) },
            ],
          ],
          [
            "Edit",
            [
              {
                label: "Copy selection",
                run: () =>
                  void navigator.clipboard
                    .writeText(selection.current)
                    .catch(() => notify("Copy is blocked by this browser")),
              },
              { label: "Paste", run: () => void paste() },
              "separator",
              { label: "Clear screen", run: () => setEntries([]) },
              {
                label: "Forget history",
                run: () => {
                  setHistory([]);
                  localStorage.removeItem(HISTORY_KEY);
                },
              },
            ],
          ],
          [
            "View",
            [
              { label: "One or two-line prompt", run: togglePrompt },
              { label: "Zoom in", run: () => zoom(1) },
              { label: "Zoom out", run: () => zoom(-1) },
              "separator",
              { label: "Preferences", run: () => openApp("settings") },
            ],
          ],
          ["Help", [{ label: "Commands", run: () => void execute("help") }]],
        ]}
      />
      <div
        onPointerUp={() => {
          selection.current = window.getSelection()?.toString() ?? "";
        }}
        className="terminal-screen"
        ref={screen}
        onClick={() => {
          if (!window.getSelection()?.toString()) {
            field.current?.focus({ preventScroll: true });
          }
        }}
      >
        <div role="log" aria-label="Terminal output">
          {entries.map((entry, index) =>
            entry.kind === "input" ? (
              <div key={index}>
                <Prompt cwd={entry.cwd} ok={entry.ok} root={entry.root} />
                {entry.text}
              </div>
            ) : (
              <div key={index}>
                {entry.lines.map((line, at) => (
                  <OutputLine key={at} line={line} />
                ))}
              </div>
            )
          )}
        </div>
        <label className="terminal-input">
          {!running && <Prompt cwd={cwd} ok={ok} root={session.root} />}
          <Typed
            parts={highlight(input, name => isCommand(name, known))}
            caret={caret}
            ghost={ghost}
          />
          <input
            ref={field}
            aria-label="Terminal command"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={input}
            onChange={event =>
              type(
                event.target.value,
                event.target.selectionStart ?? event.target.value.length
              )
            }
            onKeyDown={onKeyDown}
            onSelect={event =>
              setCaret(event.currentTarget.selectionStart ?? 0)
            }
          />
        </label>
      </div>
      <div className="terminal-hints" aria-label="Suggested commands">
        {suggestions.map(command => (
          <button key={command} onClick={() => void execute(command)}>
            {command}
          </button>
        ))}
      </div>
    </div>
  );
}
