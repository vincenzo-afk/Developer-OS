import { useEffect, useMemo, useRef, useState } from "react";
import {
  FolderGit2,
  Lock,
  LogOut,
  Power,
  RotateCcw,
  Search,
  Settings,
} from "lucide-react";
import { profile, repos } from "@/data/portfolio";
import { searchDesktop, type SearchResult } from "@/lib/desktopSearch";
import {
  appIds,
  apps,
  desktopApps,
  isAppId,
  menuCategories,
  type AppId,
  type CategoryId,
} from "./registry";
import type { PowerAction } from "./context";
import { AppIcon } from "./ui";

const powerButtons = [
  ["lock", "Lock screen", Lock],
  ["logout", "Log out", LogOut],
  ["restart", "Restart", RotateCcw],
  ["off", "Shut down", Power],
] as const;

type Tab = "favourites" | "all" | CategoryId;
const tabs: [Tab, string][] = [
  ["favourites", "Favourites"],
  ["all", "All applications"],
  ...(Object.entries(menuCategories) as [CategoryId, string][]),
];
const searchable = appIds.map(id => ({ id, ...apps[id] }));
const asResult = (id: AppId): SearchResult => ({
  kind: "app",
  id,
  title: apps[id].title,
  subtitle: apps[id].about,
});

export function StartMenu({
  onApp,
  onProject,
  onPower,
  onClose,
}: {
  onApp: (id: AppId) => void;
  onProject: (name: string) => void;
  onPower: (action: PowerAction) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("favourites");
  const [selected, setSelected] = useState(0);
  const list = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    if (query.trim()) return searchDesktop(query, searchable, repos);
    if (tab === "favourites") return desktopApps.map(asResult);
    return appIds
      .filter(id => tab === "all" || apps[id].category === tab)
      .map(asResult);
  }, [query, tab]);

  useEffect(() => {
    list.current?.children[selected]?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const launch = (result: SearchResult | undefined) => {
    if (!result) return;
    if (result.kind === "repo") onProject(result.id);
    else if (isAppId(result.id)) onApp(result.id);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Escape") onClose();
    else if (event.key === "Enter") launch(results[selected]);
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setSelected(
        at => (at + step + results.length) % Math.max(1, results.length)
      );
    }
  };

  return (
    <div className="start-menu" role="dialog" aria-label="Applications">
      <div className="start-search">
        <Search size={16} aria-hidden="true" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="start-results"
          aria-activedescendant={
            results.length ? `start-result-${selected}` : undefined
          }
          aria-label="Search applications and projects"
          placeholder="Search applications and projects"
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setSelected(0);
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <div className="start-body">
        <nav aria-label="Categories">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              aria-pressed={!query && tab === id}
              onClick={() => {
                setTab(id);
                setQuery("");
                setSelected(0);
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <ul id="start-results" role="listbox" aria-label="Results" ref={list}>
          {results.map((result, index) => (
            <li
              key={`${result.kind}-${result.id}`}
              id={`start-result-${index}`}
              role="option"
              aria-selected={index === selected}
              onPointerMove={() => setSelected(index)}
              onClick={() => launch(result)}
            >
              {result.kind === "app" && isAppId(result.id) ? (
                <AppIcon id={result.id} size={30} />
              ) : (
                <span className="repo-icon">
                  <FolderGit2 size={18} />
                </span>
              )}
              <span>
                <strong>{result.title}</strong>
                <small>{result.subtitle}</small>
              </span>
            </li>
          ))}
          {!results.length && (
            <li className="empty">Nothing matches “{query}”.</li>
          )}
        </ul>
      </div>
      <footer>
        <img src={profile.avatar} alt="" width={26} height={26} />
        <span>{profile.name}</span>
        <button aria-label="Settings" onClick={() => onApp("settings")}>
          <Settings size={16} />
        </button>
        {powerButtons.map(([action, label, Icon]) => (
          <button
            key={action}
            aria-label={label}
            title={label}
            onClick={() => onPower(action)}
          >
            <Icon size={16} />
          </button>
        ))}
      </footer>
    </div>
  );
}
