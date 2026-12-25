import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft,
  ArrowUp,
  ExternalLink,
  FilePenLine,
  FilePlus2,
  FileText,
  Folder,
  FolderGit2,
  FolderPlus,
  Github,
  LayoutGrid,
  List,
  Pin,
  PinOff,
  Search,
  SquareTerminal,
} from "lucide-react";
import { repos, repoUrl, type PortfolioRepo } from "@/data/portfolio";
import {
  readProjectWorkspace,
  recordRecentProject,
  sortExplorerItems,
  togglePinnedProject,
  writeProjectWorkspace,
  type ExplorerSort,
  type ProjectWorkspace,
} from "@/lib/explorerWorkspace";
import {
  canWrite,
  displayPath,
  HOME,
  joinPath,
  lookup,
  makeDir,
  movePath,
  projectPath,
  removePath,
  useFiles,
  VfsError,
  writeFile,
  type VfsNode,
} from "@/lib/vfs";
import { useDesktop } from "@/desktop/context";
import type { AppProps } from "@/desktop/registry";
import {
  deleteFromTrash,
  emptyTrash,
  moveToTrash,
  restoreFromTrash,
  TRASH,
} from "@/lib/trash";
import { MenuBar, PopupMenu, StatusTag, type MenuState } from "@/desktop/ui";

const PINNED = "pinned:";
const RECENT = "recent:";
const PROJECTS = `${HOME}/projects`;
const places: [string, string][] = [
  [HOME, "Home"],
  [`${HOME}/Desktop`, "Desktop"],
  [`${HOME}/Documents`, "Documents"],
  [`${HOME}/Downloads`, "Downloads"],
  [PROJECTS, "Projects"],
  [`${HOME}/missions`, "Missions"],
  [`${HOME}/research`, "Research"],
  [`${HOME}/skills`, "Skills"],
  [`${HOME}/achievements`, "Achievements"],
  [TRASH, "Trash"],
  ["/", "File system"],
];
const names = repos.map(repo => repo.name);

/** The question shown under the toolbar while a file is being changed. */
type Task =
  | { kind: "folder"; value: string }
  | { kind: "file"; value: string }
  | { kind: "rename"; value: string; item: Item }
  | { kind: "delete"; value: string; item: Item };
const taskLabels = {
  folder: ["New folder name", "Create"],
  file: ["New file name", "Create"],
  rename: ["New name", "Rename"],
  delete: ["", "Delete"],
} as const;

type Item = { name: string; path: string; node: VfsNode };
const repoOf = (item: Item | undefined): PortfolioRepo | undefined =>
  item?.node.type === "dir" ? item.node.repo : undefined;

function projectItems(list: string[]): Item[] {
  return list.flatMap(name => {
    const path = projectPath(name);
    const node = lookup(path);
    return node ? [{ name, path, node }] : [];
  });
}

export default function Files({ win }: AppProps) {
  const { openUrl, openApp, setTitle } = useDesktop();
  const [hidden, setHidden] = useState(false);
  const [trail, setTrail] = useState([HOME]);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ExplorerSort>("name");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [reading, setReading] = useState<Item | null>(null);
  const [workspace, setWorkspace] = useState<ProjectWorkspace>(() =>
    readProjectWorkspace(names)
  );
  const [task, setTask] = useState<Task | null>(null);
  const [error, setError] = useState("");
  const [menu, setMenu] = useState<MenuState | null>(null);
  const revision = useFiles();
  const path = trail[trail.length - 1];

  const closeMenu = useCallback(() => setMenu(null), []);
  const save = (next: ProjectWorkspace) =>
    setWorkspace(writeProjectWorkspace(next, names));
  const visit = (next: string) => {
    setTrail(current => [...current, next].slice(-50));
    setSelected("");
    setQuery("");
    setReading(null);
    setTask(null);
    setError("");
  };

  // A project target selects it inside ~/projects; anything else is opened.
  useEffect(() => {
    if (!win.target) return;
    const name = win.target.startsWith(`${PROJECTS}/`)
      ? win.target.slice(PROJECTS.length + 1)
      : "";
    visit(name ? PROJECTS : win.target);
    setSelected(name);
  }, [win.target, win.request]);

  const items = useMemo<Item[]>(() => {
    let list: Item[];
    if (path === PINNED) list = projectItems(workspace.pinnedNames);
    else if (path === RECENT) list = projectItems(workspace.recentNames);
    else {
      const node = lookup(path);
      if (node?.type !== "dir") return [];
      list = Array.from(node.children, ([name, child]) => ({
        name,
        path: `${path === "/" ? "" : path}/${name}`,
        node: child,
      })).filter(item => hidden || !item.name.startsWith("."));
      if (path === PROJECTS) {
        const order = sortExplorerItems(repos, sort).map(repo => repo.name);
        list.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
      }
    }
    const needle = query.trim().toLowerCase();
    return list.filter(item =>
      `${item.name} ${repoOf(item)?.description ?? ""} ${repoOf(item)?.language ?? ""}`
        .toLowerCase()
        .includes(needle)
    );
  }, [path, query, sort, workspace, revision, hidden]);

  // Looked up again so that edits made elsewhere show here.
  const readingNode = reading && lookup(reading.path);
  const current = items.find(item => item.name === selected);
  const repo = repoOf(current);
  const virtual = path === PINNED || path === RECENT;

  const writable = !virtual && canWrite(joinPath(path, "file"));
  const inTrash = path === TRASH;
  const placeName =
    places.find(([place]) => place === path)?.[1] ??
    (path === PINNED
      ? "Pinned"
      : path === RECENT
        ? "Recent"
        : path.slice(path.lastIndexOf("/") + 1));
  useEffect(
    () => setTitle(win.id, `${placeName} - File Manager`),
    [setTitle, win.id, placeName]
  );
  /** Runs a file change and shows the reason if it fails. */
  const attempt = (change: () => void) => {
    try {
      change();
      setError("");
      return true;
    } catch (problem) {
      if (!(problem instanceof VfsError)) throw problem;
      setError(problem.message);
      return false;
    }
  };
  const discard = (item: Item) => {
    if (item.path.startsWith(`${TRASH}/`)) {
      ask({ kind: "delete", value: "", item });
    } else if (attempt(() => moveToTrash(item.path))) setSelected("");
  };
  const ask = (next: Task) => {
    setError("");
    setTask(next);
  };
  const edit = (item: Item) =>
    openApp("editor", { target: item.path, fresh: true });
  const finishTask = () => {
    if (!task) return;
    const name = task.value.trim();
    const done = attempt(() => {
      if (task.kind === "delete") {
        if (inTrash) deleteFromTrash(task.item.name);
        else removePath(task.item.path);
        setSelected("");
      } else {
        if (!name || name.includes("/") || name === "." || name === "..") {
          throw new VfsError("That is not a usable name");
        }
        const target = joinPath(path, name);
        if (lookup(target)) throw new VfsError("That name is already used");
        if (task.kind === "folder") makeDir(target);
        else if (task.kind === "file") writeFile(target, "");
        else movePath(task.item.path, target);
        setSelected(name);
      }
    });
    if (done) setTask(null);
  };
  const showMenu = (event: React.MouseEvent, item?: Item) => {
    event.preventDefault();
    event.stopPropagation();
    const items: MenuState["items"] = [];
    if (item) {
      setSelected(item.name);
      items.push({ label: "Open", run: () => open(item) });
      if (item.node.type === "file") {
        items.push({ label: "Edit", run: () => edit(item) });
      }
      if (inTrash) {
        items.push({
          label: "Restore",
          run: () => attempt(() => restoreFromTrash(item.name)),
        });
      }
      if (canWrite(item.path)) {
        items.push(
          "separator",
          {
            label: "Rename",
            run: () => ask({ kind: "rename", value: item.name, item }),
          },
          {
            label: inTrash ? "Delete" : "Move to Trash",
            danger: true,
            run: () => discard(item),
          }
        );
      }
    } else {
      if (writable) {
        items.push(
          {
            label: "New folder",
            run: () => ask({ kind: "folder", value: "" }),
          },
          { label: "New file", run: () => ask({ kind: "file", value: "" }) },
          "separator"
        );
      }
      items.push({
        label: "Open terminal here",
        run: () =>
          openApp("terminal", {
            fresh: true,
            target: virtual ? undefined : path,
          }),
      });
    }
    setMenu({ x: event.clientX, y: event.clientY, items });
  };

  const open = (item: Item) => {
    const project = repoOf(item);
    if (project) save(recordRecentProject(workspace, project.name));
    if (item.node.type === "dir") visit(item.path);
    else setReading(item);
  };

  return (
    <div className="files">
      <aside>
        {places.map(([place, label]) => (
          <button
            key={place}
            aria-current={path === place ? "page" : undefined}
            onClick={() => visit(place)}
          >
            <Folder size={15} /> {label}
          </button>
        ))}
        <hr />
        <button
          aria-current={path === PINNED ? "page" : undefined}
          onClick={() => visit(PINNED)}
        >
          <Pin size={15} /> Pinned <small>{workspace.pinnedNames.length}</small>
        </button>
        <button
          aria-current={path === RECENT ? "page" : undefined}
          onClick={() => visit(RECENT)}
        >
          <FolderGit2 size={15} /> Recent{" "}
          <small>{workspace.recentNames.length}</small>
        </button>
      </aside>
      <div className="files-main">
        <MenuBar
          menus={[
            [
              "File",
              [
                {
                  label: "New folder",
                  disabled: !writable,
                  run: () => ask({ kind: "folder", value: "" }),
                },
                {
                  label: "New file",
                  disabled: !writable,
                  run: () => ask({ kind: "file", value: "" }),
                },
                "separator",
                {
                  label: "Open terminal here",
                  disabled: virtual,
                  run: () => openApp("terminal", { fresh: true, target: path }),
                },
              ],
            ],
            [
              "Edit",
              [
                {
                  label: "Rename",
                  disabled: !current || !canWrite(current.path),
                  run: () =>
                    current &&
                    ask({ kind: "rename", value: current.name, item: current }),
                },
                {
                  label: inTrash ? "Delete" : "Move to Trash",
                  disabled: !current || !canWrite(current.path),
                  run: () => current && discard(current),
                },
              ],
            ],
            [
              "View",
              [
                {
                  label: view === "grid" ? "View as list" : "View as icons",
                  run: () => setView(view === "grid" ? "list" : "grid"),
                },
                {
                  label: hidden ? "Hide hidden files" : "Show hidden files",
                  run: () => setHidden(!hidden),
                },
              ],
            ],
            [
              "Go",
              places.map(([place, label]) => ({
                label,
                run: () => visit(place),
              })),
            ],
          ]}
        />
        <div className="toolbar">
          <button
            aria-label="Back"
            disabled={trail.length < 2 && !reading}
            onClick={() => {
              if (reading) setReading(null);
              else setTrail(trail.slice(0, -1));
            }}
          >
            <ArrowLeft size={16} />
          </button>
          <button
            aria-label="Parent folder"
            disabled={virtual || path === "/"}
            onClick={() => visit(path.replace(/\/[^/]+$/, "") || "/")}
          >
            <ArrowUp size={16} />
          </button>
          <code>
            {virtual
              ? path === PINNED
                ? "Pinned projects"
                : "Recent projects"
              : displayPath(reading?.path ?? path)}
          </code>
          <label className="search">
            <Search size={14} aria-hidden="true" />
            <input
              aria-label="Filter this folder"
              placeholder="Filter"
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
          </label>
          {path === PROJECTS && (
            <select
              aria-label="Sort by"
              value={sort}
              onChange={event => setSort(event.target.value as ExplorerSort)}
            >
              <option value="name">Name</option>
              <option value="recent">Last push</option>
              <option value="stars">Stars</option>
              <option value="language">Language</option>
              <option value="status">Status</option>
            </select>
          )}
          <button
            aria-label="New folder"
            title="New folder"
            disabled={!writable}
            onClick={() => ask({ kind: "folder", value: "" })}
          >
            <FolderPlus size={16} />
          </button>
          <button
            aria-label="New file"
            title="New file"
            disabled={!writable}
            onClick={() => ask({ kind: "file", value: "" })}
          >
            <FilePlus2 size={16} />
          </button>
          <button
            aria-label={view === "grid" ? "List view" : "Grid view"}
            onClick={() => setView(view === "grid" ? "list" : "grid")}
          >
            {view === "grid" ? <List size={16} /> : <LayoutGrid size={16} />}
          </button>
        </div>
        {task && (
          <form
            className="file-task"
            onSubmit={event => {
              event.preventDefault();
              finishTask();
            }}
            onKeyDown={event => {
              if (event.key === "Escape") setTask(null);
            }}
          >
            {task.kind === "delete" ? (
              <span>Delete {task.item.name}?</span>
            ) : (
              <input
                key={task.kind}
                autoFocus
                aria-label={taskLabels[task.kind][0]}
                placeholder={taskLabels[task.kind][0]}
                value={task.value}
                onChange={event =>
                  setTask({ ...task, value: event.target.value })
                }
              />
            )}
            <button
              className="button primary"
              type="submit"
              autoFocus={task.kind === "delete"}
            >
              {taskLabels[task.kind][1]}
            </button>
            <button
              className="button"
              type="button"
              onClick={() => setTask(null)}
            >
              Cancel
            </button>
          </form>
        )}
        {error && (
          <p className="file-error" role="alert">
            {error}
          </p>
        )}
        {readingNode?.type === "file" ? (
          <pre className="reader">{readingNode.content}</pre>
        ) : (
          <div className="files-body" onContextMenu={event => showMenu(event)}>
            <ul className={`files-${view}`}>
              {items.map(item => (
                <li key={item.path}>
                  <button
                    aria-pressed={item.name === selected}
                    onClick={event => {
                      setSelected(item.name);
                      if (event.detail === 0) open(item);
                    }}
                    onDoubleClick={() => open(item)}
                    onContextMenu={event => showMenu(event, item)}
                    onKeyDown={event => {
                      if (!canWrite(item.path)) return;
                      if (event.key === "F2") {
                        ask({ kind: "rename", value: item.name, item });
                      } else if (event.key === "Delete") {
                        discard(item);
                      }
                    }}
                  >
                    {item.node.type === "dir" ? (
                      <Folder
                        className="folder"
                        size={view === "grid" ? 38 : 18}
                      />
                    ) : (
                      <FileText size={view === "grid" ? 38 : 18} />
                    )}
                    <span>{item.name}</span>
                    {view === "list" && (
                      <small>
                        {repoOf(item)?.language ??
                          (item.node.type === "dir" ? "folder" : "text")}
                      </small>
                    )}
                  </button>
                </li>
              ))}
              {!items.length && <li className="empty">Nothing here yet.</li>}
            </ul>
            {current && (
              <aside className="details" aria-label={`${current.name} details`}>
                <h3>{current.name}</h3>
                {repo ? (
                  <>
                    <StatusTag status={repo.status} />
                    <p>{repo.description}</p>
                    <dl>
                      <dt>Language</dt>
                      <dd>{repo.language}</dd>
                      <dt>Category</dt>
                      <dd>{repo.category}</dd>
                      <dt>Stars</dt>
                      <dd>{repo.stars}</dd>
                      <dt>Last push</dt>
                      <dd>{repo.pushedAt}</dd>
                    </dl>
                    {repo.homepage && (
                      <button
                        className="button primary"
                        onClick={() => openUrl(repo.homepage!)}
                      >
                        <ExternalLink size={14} /> Run demo
                      </button>
                    )}
                    <a
                      className="button"
                      href={repoUrl(repo.name)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Github size={14} /> Source
                    </a>
                    <button
                      className="button"
                      onClick={() =>
                        save(togglePinnedProject(workspace, repo.name))
                      }
                    >
                      {workspace.pinnedNames.includes(repo.name) ? (
                        <>
                          <PinOff size={14} /> Unpin
                        </>
                      ) : (
                        <>
                          <Pin size={14} /> Pin
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <button
                    className="button primary"
                    onClick={() => open(current)}
                  >
                    Open
                  </button>
                )}
              </aside>
            )}
          </div>
        )}
        <footer className="statusbar">
          <span>
            {items.length} {items.length === 1 ? "item" : "items"}
            {writable ? "" : ", read-only"}
          </span>
          {inTrash && items.length > 0 && (
            <button onClick={() => attempt(emptyTrash)}>Empty Trash</button>
          )}
          {reading && (
            <button onClick={() => edit(reading)}>
              <FilePenLine size={13} /> Edit
            </button>
          )}
          <button
            onClick={() =>
              openApp("terminal", {
                fresh: true,
                target: virtual ? undefined : path,
              })
            }
          >
            <SquareTerminal size={13} /> Open terminal
          </button>
        </footer>
      </div>
      {menu &&
        createPortal(
          <PopupMenu menu={menu} onClose={closeMenu} />,
          document.body
        )}
    </div>
  );
}
