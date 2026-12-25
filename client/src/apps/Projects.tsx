import { useMemo, useState } from "react";
import { ExternalLink, Github, Search, Star } from "lucide-react";
import {
  categories,
  repos,
  repoUrl,
  statusLabel,
  syncedAt,
  type RepoStatus,
} from "@/data/portfolio";
import { sortExplorerItems, type ExplorerSort } from "@/lib/explorerWorkspace";
import { useDesktop } from "@/desktop/context";
import { StatusTag } from "@/desktop/ui";

const counts = new Map(
  categories.map(name => [
    name,
    repos.filter(repo => repo.category === name).length,
  ])
);

export default function Projects() {
  const { openUrl } = useDesktop();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState<RepoStatus | "">("");
  const [sort, setSort] = useState<ExplorerSort>("recent");
  const shown = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return sortExplorerItems(
      repos.filter(repo => {
        const text =
          `${repo.name} ${repo.description} ${repo.language} ${repo.topics?.join(" ")}`.toLowerCase();
        return (
          (category ? repo.category === category : repo.category !== "Forks") &&
          (!status || repo.status === status) &&
          terms.every(term => text.includes(term))
        );
      }),
      sort
    );
  }, [query, category, status, sort]);

  return (
    <div className="projects">
      <aside aria-label="Categories">
        <button aria-pressed={!category} onClick={() => setCategory("")}>
          All original work{" "}
          <small>{repos.length - (counts.get("Forks") ?? 0)}</small>
        </button>
        {categories.map(name => (
          <button
            key={name}
            aria-pressed={category === name}
            onClick={() => setCategory(name)}
          >
            {name} <small>{counts.get(name)}</small>
          </button>
        ))}
      </aside>
      <div className="projects-main">
        <div className="toolbar">
          <label className="search">
            <Search size={14} aria-hidden="true" />
            <input
              aria-label="Search projects"
              placeholder="Search name, description, language, topic"
              value={query}
              onChange={event => setQuery(event.target.value)}
            />
          </label>
          <select
            aria-label="Status"
            value={status}
            onChange={event => setStatus(event.target.value as RepoStatus | "")}
          >
            <option value="">Any status</option>
            {(Object.keys(statusLabel) as RepoStatus[])
              .filter(item => item !== "fork")
              .map(item => (
                <option key={item} value={item}>
                  {statusLabel[item]}
                </option>
              ))}
          </select>
          <select
            aria-label="Sort by"
            value={sort}
            onChange={event => setSort(event.target.value as ExplorerSort)}
          >
            <option value="recent">Last push</option>
            <option value="stars">Stars</option>
            <option value="name">Name</option>
            <option value="language">Language</option>
          </select>
        </div>
        <ul className="project-list">
          {shown.map(repo => (
            <li key={repo.name}>
              <div>
                <h3>{repo.name}</h3>
                <StatusTag status={repo.status} />
              </div>
              <p>{repo.description}</p>
              <footer>
                <span>{repo.language}</span>
                <span>
                  <Star size={12} aria-label="Stars" /> {repo.stars}
                </span>
                <span>{repo.pushedAt}</span>
                {repo.homepage && (
                  <button onClick={() => openUrl(repo.homepage!)}>
                    <ExternalLink size={13} /> Demo
                  </button>
                )}
                <a href={repoUrl(repo.name)} target="_blank" rel="noreferrer">
                  <Github size={13} /> Source
                </a>
              </footer>
            </li>
          ))}
          {!shown.length && (
            <li className="empty">No project matches these filters.</li>
          )}
        </ul>
        <footer className="statusbar">
          <span>
            {shown.length} shown, synced from GitHub on {syncedAt}
          </span>
        </footer>
      </div>
    </div>
  );
}
