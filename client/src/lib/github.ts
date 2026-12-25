import { useEffect, useState } from "react";
import {
  profile,
  snapshotTotals,
  syncedAt,
  totalsFrom,
  type GitHubTotals,
} from "@/data/portfolio";

const API = `https://api.github.com/users/${profile.handle}`;
const CACHE_KEY = "developer-os-github-v2";
const CACHE_MS = 15 * 60_000;

export type GitHubState = {
  totals: GitHubTotals;
  /** "snapshot" means the figures shipped with the site, not a live answer. */
  source: "live" | "snapshot";
  asOf: string;
  loading: boolean;
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json() as Promise<T>;
}

type ApiUser = { public_repos: number; followers: number; following: number };
type ApiRepo = {
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  pushed_at: string;
};

async function fetchTotals() {
  const user = await getJson<ApiUser>(API);
  const pages = Math.ceil(user.public_repos / 100);
  const rows = (
    await Promise.all(
      Array.from({ length: pages }, (_, index) =>
        getJson<ApiRepo[]>(`${API}/repos?per_page=100&page=${index + 1}`)
      )
    )
  ).flat();
  return totalsFrom(
    {
      publicRepos: user.public_repos,
      followers: user.followers,
      following: user.following,
    },
    rows.map(row => ({
      stars: row.stargazers_count,
      forks: row.forks_count,
      language: row.language ?? "",
      pushedAt: row.pushed_at,
    }))
  );
}

type Cached = { at: number; totals: GitHubTotals };
let pending: Promise<Cached> | null = null;

function loadTotals() {
  pending ??= (async () => {
    try {
      const saved = JSON.parse(
        sessionStorage.getItem(CACHE_KEY) ?? "null"
      ) as Cached | null;
      if (saved && Date.now() - saved.at < CACHE_MS) return saved;
    } catch {
      // Fall through to the network.
    }
    const fresh = { at: Date.now(), totals: await fetchTotals() };
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
    } catch {
      // The cache only saves API quota.
    }
    return fresh;
  })();
  return pending;
}

export function useGitHub(): GitHubState {
  const [state, setState] = useState<GitHubState>({
    totals: snapshotTotals,
    source: "snapshot",
    asOf: syncedAt,
    loading: true,
  });
  useEffect(() => {
    let active = true;
    loadTotals()
      .then(({ totals, at }) => {
        if (!active) return;
        const asOf = new Date(at).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        });
        setState({ totals, source: "live", asOf, loading: false });
      })
      .catch(() => {
        if (active) setState(current => ({ ...current, loading: false }));
      });
    return () => {
      active = false;
    };
  }, []);
  return state;
}

type ApiEvent = {
  id: string;
  type: string;
  created_at: string;
  repo: { name: string };
  payload: {
    action?: string;
    ref_type?: string;
    number?: number;
    pull_request?: { number: number; merged?: boolean };
  };
};
export type ActivityItem = {
  id: string;
  at: string;
  repo: string;
  text: string;
};

export function describeEvent(event: ApiEvent): string | null {
  const { payload } = event;
  switch (event.type) {
    case "PushEvent":
      return "pushed to";
    case "PullRequestEvent": {
      const verb =
        payload.action === "closed" && payload.pull_request?.merged
          ? "merged"
          : payload.action;
      return `${verb} PR #${payload.number ?? payload.pull_request?.number} in`;
    }
    case "IssuesEvent":
      return `${payload.action} an issue in`;
    case "IssueCommentEvent":
      return "commented in";
    case "CreateEvent":
      return `created a ${payload.ref_type} in`;
    case "ReleaseEvent":
      return "released";
    case "WatchEvent":
      return "starred";
    case "ForkEvent":
      return "forked";
    default:
      return null;
  }
}

export function useActivity() {
  const [state, setState] = useState<{
    items: ActivityItem[];
    status: "loading" | "ready" | "unavailable";
  }>({ items: [], status: "loading" });
  useEffect(() => {
    let active = true;
    getJson<ApiEvent[]>(`${API}/events/public?per_page=40`)
      .then(events => {
        if (!active) return;
        const items = events
          .flatMap(event => {
            const text = describeEvent(event);
            return text
              ? [
                  {
                    id: event.id,
                    at: event.created_at,
                    repo: event.repo.name,
                    text,
                  },
                ]
              : [];
          })
          .slice(0, 12);
        setState({ items, status: "ready" });
      })
      .catch(() => active && setState({ items: [], status: "unavailable" }));
    return () => {
      active = false;
    };
  }, []);
  return state;
}
