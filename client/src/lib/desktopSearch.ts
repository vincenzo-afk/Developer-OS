import type { PortfolioRepo } from "@/data/portfolio";

export type SearchableApp = { id: string; title: string; about: string };
export type SearchResult = {
  kind: "app" | "repo";
  id: string;
  title: string;
  subtitle: string;
};

/** Every term must match. Title matches rank above description matches. */
export function searchDesktop(
  query: string,
  apps: SearchableApp[],
  repos: PortfolioRepo[],
  limit = 14
): SearchResult[] {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const rank = (title: string, body: string) => {
    const name = title.toLowerCase();
    const all = `${name} ${body.toLowerCase()}`;
    if (!terms.every(term => all.includes(term))) return -1;
    if (name.startsWith(terms[0])) return 0;
    return terms.some(term => name.includes(term)) ? 1 : 2;
  };
  return [
    ...apps.map(app => ({
      rank: rank(app.title, `${app.id} ${app.about}`),
      kind: "app" as const,
      id: app.id,
      title: app.title,
      subtitle: app.about,
    })),
    ...repos.map(repo => ({
      rank: rank(
        repo.name,
        `${repo.description} ${repo.language} ${repo.category} ${repo.status}`
      ),
      kind: "repo" as const,
      id: repo.name,
      title: repo.name,
      subtitle: `${repo.category} · ${repo.language}`,
    })),
  ]
    .filter(item => item.rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ rank: _rank, ...item }) => item);
}
