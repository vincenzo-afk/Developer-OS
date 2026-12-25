import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowUp,
  ExternalLink,
  FileText,
  Folder,
  FolderGit2,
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
  displayPath,
  HOME,
  lookup,
  projectPath,
  type VfsNode,
} from "@/lib/vfs";
import { useDesktop } from "@/desktop/context";
import type { AppProps } from "@/desktop/registry";
import { StatusTag } from "@/desktop/ui";

const PINNED = "pinned:";
const RECENT = "recent:";
const PROJECTS = `${HOME}/projects`;
const places: [string, string][] = [
  [HOME, "Home"],
  [PROJECTS, "Projects"],
  [`${HOME}/missions`, "Missions"],
  [`${HOME}/research`, "Research"],
  [`${HOME}/skills`, "Skills"],
  [`${HOME}/achievements`, "Achievements"],
  ["/", "File system"],
];
const names = repos.map(repo => repo.name);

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
  const { openUrl, openApp } = useDesktop();
  const [trail, setTrail] = useState([HOME]);
  const [selected, setSelected] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ExplorerSort>("name");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [reading, setReading] = useState<Item | null>(null);
  const [workspace, setWorkspace] = useState<ProjectWorkspace>(() =>
    readProjectWorkspace(names)
  );
  const path = trail[trail.length - 1];

  const save = (next: ProjectWorkspace) =>
    setWorkspace(writeProjectWorkspace(next, names));
  const visit = (next: string) => {
    setTrail(current => [...current, next].slice(-50));
    setSelected("");
    setQuery("");
    setReading(null);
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
      })).filter(item => !item.name.startsWith("."));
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
  }, [path, query, sort, workspace]);

  const current = items.find(item => item.name === selected);
  const repo = repoOf(current);
  const virtual = path === PINNED || path === RECENT;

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
            aria-label={view === "grid" ? "List view" : "Grid view"}
            onClick={() => setView(view === "grid" ? "list" : "grid")}
          >
            {view === "grid" ? <List size={16} /> : <LayoutGrid size={16} />}
          </button>
        </div>
        {reading?.node.type === "file" ? (
          <pre className="reader">{reading.node.content}</pre>
        ) : (
          <div className="files-body">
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
            {items.length} {items.length === 1 ? "item" : "items"}, read-only
          </span>
          <button onClick={() => openApp("terminal", { fresh: true })}>
            <SquareTerminal size={13} /> Open terminal
          </button>
        </footer>
      </div>
    </div>
  );
}
