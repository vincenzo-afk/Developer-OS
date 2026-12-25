import { describe, expect, it } from "vitest";
import type { PortfolioRepo } from "@/data/portfolio";
import { searchDesktop } from "./desktopSearch";

const apps = [
  { id: "browser", title: "Browser", about: "Open live demos" },
  { id: "projects", title: "Projects", about: "Search every repository" },
];
const repos: PortfolioRepo[] = [
  {
    name: "NOVA",
    description: "Autonomous multi-agent execution system",
    language: "Python",
    stars: 0,
    status: "building",
    category: "AI Systems",
  },
];
const ids = (query: string, limit?: number) =>
  searchDesktop(query, apps, repos, limit).map(result => result.id);

describe("searchDesktop", () => {
  it("matches apps and repositories on every term", () => {
    expect(ids("pro")).toEqual(["projects"]);
    expect(ids("agent python")).toEqual(["NOVA"]);
    expect(ids("agent rust")).toEqual([]);
  });

  it("is empty for a blank query and respects the limit", () => {
    expect(ids("  ")).toEqual([]);
    expect(ids("o", 2)).toHaveLength(2);
  });
});
