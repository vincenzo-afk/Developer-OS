// Programs that take over the terminal window until they quit.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useDesktop } from "@/desktop/context";
import type { Line, Program } from "@/lib/shellTypes";
import { human, memory, processLine } from "@/lib/shellSystem";
import { displayPath, lookup, VfsError, writeFile } from "@/lib/vfs";

type Key = { keys: string; label: string; run: () => void };

function KeyBar({ keys }: { keys: Key[] }) {
  return (
    <div className="program-keys">
      {keys.map(item => (
        <button key={item.keys} onClick={item.run}>
          <kbd>{item.keys}</kbd> {item.label}
        </button>
      ))}
    </div>
  );
}

function Nano({ path, onQuit }: { path: string; onQuit: () => void }) {
  const [node] = useState(() => lookup(path));
  const [saved, setSaved] = useState(node?.type === "file" ? node.content : "");
  const [text, setText] = useState(saved);
  const [asking, setAsking] = useState(false);
  const [message, setMessage] = useState(node ? "" : "New File");
  const field = useRef<HTMLTextAreaElement>(null);
  const changed = text !== saved;

  const save = () => {
    try {
      writeFile(path, text);
      setSaved(text);
      const count = text ? text.replace(/\n$/, "").split("\n").length : 0;
      setMessage(`Wrote ${count} ${count === 1 ? "line" : "lines"}`);
      return true;
    } catch (error) {
      if (!(error instanceof VfsError)) throw error;
      setMessage(`Error writing ${displayPath(path)}: ${error.message}`);
      return false;
    }
  };
  const quit = () => (changed ? setAsking(true) : onQuit());
  const answer = (choice: "yes" | "no" | "cancel") => {
    setAsking(false);
    if (choice === "no" || (choice === "yes" && save())) onQuit();
    else field.current?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const key = event.key.toLowerCase();
    if (asking) {
      event.preventDefault();
      if (key === "y") answer("yes");
      else if (key === "n") answer("no");
      else if (key === "escape" || (event.ctrlKey && key === "c")) {
        answer("cancel");
      }
    } else if (event.ctrlKey && (key === "o" || key === "s")) {
      event.preventDefault();
      save();
    } else if (event.ctrlKey && key === "x") {
      event.preventDefault();
      quit();
    }
  };

  return (
    <div className="program" onKeyDown={onKeyDown}>
      <header>
        <span>nano</span>
        <span>{displayPath(path)}</span>
        <span>{changed ? "Modified" : ""}</span>
      </header>
      <textarea
        ref={field}
        autoFocus
        aria-label={`Contents of ${displayPath(path)}`}
        spellCheck={false}
        value={text}
        onChange={event => {
          setText(event.target.value);
          setMessage("");
        }}
      />
      <p role="status">{asking ? "Save modified buffer?" : message}</p>
      <KeyBar
        keys={
          asking
            ? [
                { keys: "Y", label: "Yes", run: () => answer("yes") },
                { keys: "N", label: "No", run: () => answer("no") },
                { keys: "^C", label: "Cancel", run: () => answer("cancel") },
              ]
            : [
                { keys: "^O", label: "Write out", run: save },
                { keys: "^X", label: "Exit", run: quit },
              ]
        }
      />
    </div>
  );
}

/** A read-only screen that closes with q. */
function Screen({
  title,
  onQuit,
  children,
}: {
  title: string;
  onQuit: () => void;
  children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => body.current?.focus(), []);
  return (
    <div
      className="program"
      onKeyDown={event => {
        if (event.key === "q" || (event.ctrlKey && event.key === "c")) {
          event.preventDefault();
          onQuit();
        }
      }}
    >
      <div
        className="program-body"
        ref={body}
        tabIndex={0}
        role="region"
        aria-label={title}
      >
        {children}
      </div>
      <KeyBar keys={[{ keys: "q", label: "Quit", run: onQuit }]} />
    </div>
  );
}

function Top({ onQuit }: { onQuit: () => void }) {
  const { processes, startedAt } = useDesktop();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const heap = memory();
  return (
    <Screen title="top" onQuit={onQuit}>
      <div>
        top - {new Date(now).toLocaleTimeString()} up{" "}
        {Math.floor((now - startedAt) / 60_000)} min, 1 user
      </div>
      <div>
        Tasks: {processes.length} total, {navigator.hardwareConcurrency || 1}{" "}
        CPU threads
      </div>
      <div>
        {heap
          ? `Mem: ${human(heap.used)} used of ${human(heap.total)} available to this page`
          : "Mem: not reported by this browser"}
      </div>
      <div className="program-heading">
        {"   PID USER     ELAPSED   COMMAND"}
      </div>
      {processes.map(item => (
        <div key={item.pid}>{processLine(item, now)}</div>
      ))}
    </Screen>
  );
}

export function TerminalProgram({
  program,
  renderLine,
  onQuit,
}: {
  program: Program;
  renderLine: (line: Line, key: number) => ReactNode;
  onQuit: () => void;
}) {
  if (program.kind === "nano") {
    return <Nano path={program.path} onQuit={onQuit} />;
  }
  if (program.kind === "top") return <Top onQuit={onQuit} />;
  return (
    <Screen title={program.title} onQuit={onQuit}>
      {program.lines.map(renderLine)}
    </Screen>
  );
}
