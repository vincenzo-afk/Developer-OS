import { useEffect, useRef, useState } from "react";
import { applyPreset, resetConfig, setConfig, useConfig } from "@/lib/config";
import {
  complete,
  neofetch,
  promptPath,
  runShell,
  type Line,
  type ShellContext,
} from "@/lib/shell";
import { HOME } from "@/lib/vfs";
import { useDesktop } from "@/desktop/context";
import { appIds, apps, isAppId, type AppProps } from "@/desktop/registry";

type Entry =
  | { kind: "output"; lines: Line[] }
  | { kind: "input"; cwd: string; text: string; ok: boolean };

const shellApps = appIds.map(id => ({
  id,
  title: apps[id].title,
  command: apps[id].command,
}));
const suggestions = ["help", "projects", "missions", "preset", "sudo hire-me"];
const MAX_ENTRIES = 200;

function Prompt({ cwd, ok = true }: { cwd: string; ok?: boolean }) {
  const { prompt } = useConfig();
  const path = promptPath(cwd);
  if (prompt === "minimal") {
    return (
      <span className="prompt">
        <b className={ok ? "t-accent" : "t-bad"}>❯</b>{" "}
      </span>
    );
  }
  if (prompt === "oneline") {
    return (
      <span className="prompt">
        <b className="t-user">bharani@kali</b>:<b className="t-dir">{path}</b>
        ${" "}
      </span>
    );
  }
  if (prompt === "root") {
    return (
      <span className="prompt">
        <b className="t-bad">root@kali</b>:<b className="t-dir">{path}</b>#{" "}
      </span>
    );
  }
  return (
    <span className="prompt">
      <span className="t-frame">┌──(</span>
      <b className="t-user">bharani㉿kali</b>
      <span className="t-frame">)-[</span>
      <b>{path}</b>
      <span className="t-frame">]</span>
      {"\n"}
      <span className="t-frame">└─</span>
      <b className={ok ? "t-user" : "t-bad"}>$</b>{" "}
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
  const { openApp, openUrl, closeWindow, github, startedAt } = useDesktop();
  const [cwd, setCwd] = useState(HOME);
  const [input, setInput] = useState("");
  const [ok, setOk] = useState(true);
  const [history, setHistory] = useState<string[]>([]);
  const [recall, setRecall] = useState<number | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const screen = useRef<HTMLDivElement>(null);

  const context = (): ShellContext => ({
    cwd,
    history,
    config,
    totals: github.totals,
    totalsSource: github.source,
    apps: shellApps,
    now: new Date(),
    uptime: Date.now() - startedAt,
  });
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
  }, [active]);
  useEffect(() => {
    screen.current?.scrollTo(0, screen.current.scrollHeight);
  }, [entries]);

  const execute = (text: string) => {
    const command = text.trim();
    const nextHistory = command ? [...history, command] : history;
    const result = runShell(command, { ...context(), history: nextHistory });
    let shown: Entry[] = [
      ...entries,
      { kind: "input", cwd, text, ok },
      { kind: "output", lines: result.lines },
    ];
    for (const effect of result.effects) {
      switch (effect.type) {
        case "clear":
          shown = [];
          break;
        case "exit":
          closeWindow(win.id);
          break;
        case "openApp":
          if (isAppId(effect.app)) {
            openApp(effect.app, {
              target: effect.target,
              fresh: effect.app === "terminal",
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
      }
    }
    setEntries(shown.slice(-MAX_ENTRIES));
    setHistory(nextHistory);
    setRecall(null);
    setCwd(result.cwd);
    setOk(result.ok);
    setInput("");
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter") execute(input);
    else if (event.key === "Tab" && !event.shiftKey && input) {
      event.preventDefault();
      const result = complete(input, context());
      setInput(result.line);
      if (result.options.length) {
        setEntries([
          ...entries,
          { kind: "input", cwd, text: input, ok },
          { kind: "output", lines: [[result.options.join("  ")]] },
        ]);
      }
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      if (!history.length) return;
      const from = recall ?? history.length;
      const to = Math.max(0, from + (event.key === "ArrowUp" ? -1 : 1));
      setRecall(to >= history.length ? null : to);
      setInput(history[to] ?? "");
    } else if (event.ctrlKey && event.key.toLowerCase() === "l") {
      event.preventDefault();
      setEntries([]);
    } else if (
      event.ctrlKey &&
      event.key.toLowerCase() === "c" &&
      !window.getSelection()?.toString()
    ) {
      event.preventDefault();
      setEntries([...entries, { kind: "input", cwd, text: `${input}^C`, ok }]);
      setInput("");
    }
  };

  return (
    <div className="terminal">
      <div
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
                <Prompt cwd={entry.cwd} ok={entry.ok} />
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
          <Prompt cwd={cwd} ok={ok} />
          <span className="terminal-typed" aria-hidden="true">
            {input}
            <i />
          </span>
          <input
            ref={field}
            aria-label="Terminal command"
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            value={input}
            onChange={event => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            onSelect={event => {
              // The drawn cursor sits at the end, so keep the real one there.
              const { value } = event.currentTarget;
              if (
                event.currentTarget.selectionStart ===
                event.currentTarget.selectionEnd
              ) {
                event.currentTarget.setSelectionRange(
                  value.length,
                  value.length
                );
              }
            }}
          />
        </label>
      </div>
      <div className="terminal-hints" aria-label="Suggested commands">
        {suggestions.map(command => (
          <button key={command} onClick={() => execute(command)}>
            {command}
          </button>
        ))}
      </div>
    </div>
  );
}
