import { describe, expect, it } from "vitest";
import {
  categories,
  milestones,
  milestoneUnlocked,
  missions,
  profile,
  repos,
  snapshotTotals,
} from "@/data/portfolio";
import { calculate, formatNumber } from "./calculate";
import { knownFrame, toAddress, viewFor } from "./embed";
import { parseBlocks } from "./markdown";
import { hourIndex } from "./weather";

describe("portfolio record", () => {
  it("is internally consistent", () => {
    const names = new Set(repos.map(repo => repo.name));
    expect(names.size).toBe(repos.length);
    expect(snapshotTotals.publicRepos).toBe(repos.length);
    for (const mission of missions) expect(names).toContain(mission.repo);
    for (const repo of repos) {
      expect(categories).toContain(repo.category);
      if (repo.homepage) expect(repo.homepage).toMatch(/^https?:\/\//);
      if (repo.status === "live") expect(repo.homepage).toBeTruthy();
    }
  });

  it("evaluates every milestone", () => {
    expect(milestoneUnlocked("repos>=1", snapshotTotals)).toBe(true);
    expect(milestoneUnlocked("repos>=99999", snapshotTotals)).toBe(false);
    for (const milestone of milestones) {
      expect(typeof milestoneUnlocked(milestone.test, snapshotTotals)).toBe(
        "boolean"
      );
    }
  });
});

describe("calculator", () => {
  it.each([
    ["2+3*4", 14],
    ["(2+3)*4", 20],
    ["2^3^2", 512],
    ["-2^2", -4],
    ["10 ÷ 4", 2.5],
    ["0.1+0.2", 0.3],
  ])("%s = %d", (source, expected) => {
    expect(Number(formatNumber(calculate(source)))).toBe(expected);
  });

  it.each(["", "2+", "1/0", "alert(1)", "(1"])("rejects %j", source => {
    expect(() => calculate(source)).toThrow();
  });
});

describe("browser", () => {
  it("turns text into addresses", () => {
    expect(toAddress("example.com/a")).toBe("https://example.com/a");
    expect(toAddress("javascript:alert(1)")).toMatch(
      /^https:\/\/www\.bing\.com\/search/
    );
  });

  it("frames, reads or explains each address", () => {
    const site = "https://example.com/";
    const kind = (...args: Parameters<typeof viewFor>) => viewFor(...args).kind;
    expect(kind("", undefined, null)).toBe("home");
    expect(kind(site, undefined, null, "me.dev")).toBe("loading");
    expect(kind(site, { url: site, embeddable: true }, null)).toBe("frame");
    expect(kind(site, { url: site, embeddable: false }, null)).toBe("read");
    expect(kind(toAddress("two words"), undefined, null)).toBe("frame");
    // Never frame this site, even after a redirect.
    const own = { url: "https://me.dev/", embeddable: true };
    expect(kind(site, own, null, "me.dev")).toBe("own");
    // Known demos still open when the server is down.
    const down = { message: "offline", fromServer: false };
    expect(kind(profile.portfolio, undefined, down, "me.dev")).toBe("frame");
    expect(kind(site, undefined, down, "me.dev")).toBe("failed");
  });

  it("recognises YouTube links by their real host", () => {
    expect(knownFrame("https://youtu.be/dQw4w9WgXcQ")).toContain(
      "youtube-nocookie.com"
    );
    expect(knownFrame("https://evil.test/?u=youtu.be/dQw4w9WgXcQ")).toBeNull();
  });
});

describe("weather and markdown", () => {
  it("finds the current hour", () => {
    const hours = ["2026-01-01T10:00", "2026-01-01T11:00", "2026-01-01T12:00"];
    expect(hourIndex(hours, "2026-01-01T11:45")).toBe(1);
  });

  it("splits assistant answers into blocks", () => {
    const blocks = parseBlocks("Intro\n\n- one\n- two\n\n```\ncode\n```");
    expect(blocks).toHaveLength(3);
  });
});
