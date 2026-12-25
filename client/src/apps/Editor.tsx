import { useEffect, useRef, useState } from "react";
import { FilePlus2, Save } from "lucide-react";
import { useDesktop } from "@/desktop/context";
import type { AppProps } from "@/desktop/registry";
import {
  canWrite,
  displayPath,
  HOME,
  lookup,
  resolvePath,
  VfsError,
  writeFile,
} from "@/lib/vfs";

const read = (path: string) => {
  const node = path ? lookup(path) : null;
  return node?.type === "file" ? node.content : "";
};

export default function Editor({ win }: AppProps) {
  const { guardClose } = useDesktop();
  const [path, setPath] = useState(win.target ?? "");
  const [name, setName] = useState(displayPath(path));
  const [saved, setSaved] = useState(() => read(path));
  const [text, setText] = useState(saved);
  const [message, setMessage] = useState("");
  const dirty = text !== saved;
  const unsaved = useRef(dirty);
  unsaved.current = dirty;
  const handled = useRef(win.request);

  const mayDiscard = () =>
    !unsaved.current || window.confirm("Discard your unsaved changes?");
  const load = (next: string) => {
    const content = read(next);
    setPath(next);
    setName(displayPath(next));
    setSaved(content);
    setText(content);
    setMessage("");
  };

  useEffect(() => {
    guardClose(win.id, mayDiscard);
    const warn = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      guardClose(win.id, null);
      window.removeEventListener("beforeunload", warn);
    };
  }, [guardClose, win.id]);
  useEffect(() => {
    if (handled.current === win.request) return;
    handled.current = win.request;
    if (win.target && mayDiscard()) load(win.target);
  }, [win.request, win.target]);

  const save = () => {
    if (!name.trim()) return setMessage("Type a file name first.");
    const target = resolvePath(HOME, name.trim());
    if (
      target !== path &&
      lookup(target) &&
      !window.confirm(`Replace ${displayPath(target)}?`)
    ) {
      return;
    }
    try {
      writeFile(target, text);
      setPath(target);
      setName(displayPath(target));
      setSaved(text);
      setMessage("Saved in this browser.");
    } catch (error) {
      if (!(error instanceof VfsError)) throw error;
      setMessage(`Could not save: ${error.message}.`);
    }
  };

  return (
    <div
      className="editor"
      onKeyDown={event => {
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "s"
        ) {
          event.preventDefault();
          save();
        }
      }}
    >
      <form
        className="toolbar"
        onSubmit={event => {
          event.preventDefault();
          save();
        }}
      >
        <button
          type="button"
          aria-label="New file"
          title="New file"
          onClick={() => mayDiscard() && load("")}
        >
          <FilePlus2 size={16} />
        </button>
        <label className="search address">
          <input
            aria-label="File name"
            placeholder="File name, for example notes.txt"
            spellCheck={false}
            value={name}
            onChange={event => setName(event.target.value)}
          />
        </label>
        <button type="submit" aria-label="Save" title="Save (Ctrl+S)">
          <Save size={16} />
        </button>
      </form>
      <textarea
        aria-label="Text"
        spellCheck={false}
        value={text}
        onChange={event => {
          setText(event.target.value);
          setMessage("");
        }}
      />
      <footer className="statusbar">
        <span role="status">
          {message ||
            (dirty
              ? "Unsaved changes"
              : path && !canWrite(path)
                ? "Read-only: save a copy in your home folder"
                : "")}
        </span>
        <span>
          {text ? text.split("\n").length : 0} lines, {text.length} characters
        </span>
      </footer>
    </div>
  );
}
