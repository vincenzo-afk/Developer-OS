import { describe, expect, it } from "vitest";
import { repos, snapshotTotals } from "@/data/portfolio";
import { defaults } from "./config";
import {
  commands,
  complete,
  plain,
  runShell,
  type ShellContext,
} from "./shell";
import { HOME, lookup, resolvePath } from "./vfs";

const context: ShellContext = {
  cwd: HOME,
  history: ["whoami"],
  config: defaults,
  totals: snapshotTotals,
  totalsSource: "snapshot",
  apps: [{ id: "files", title: "Files", command: "thunar" }],
  now: new Date("2026-01-02T03:04:05Z"),
  uptime: 65_000,
};
const run = (line: string, extra: Partial<ShellContext> = {}) =>
  runShell(line, { ...context, ...extra });
const output = (line: string) => run(line).lines.map(plain).join("\n");

describe("filesystem", () => {
  it("resolves relative, home and parent paths", () => {
    expect(resolvePath(HOME, "projects/../about.md")).toBe(`${HOME}/about.md`);
    expect(resolvePath("/etc", "~")).toBe(HOME);
    expect(resolvePath("/", "../../..")).toBe("/");
  });

  it("has a readable directory for every repository", () => {
    for (const repo of repos) {
      expect(lookup(`${HOME}/projects/${repo.name}/README.md`)?.type).toBe(
        "file"
      );
    }
    expect(lookup("/constructor")).toBeNull();
  });
});

describe("shell", () => {
  it("changes directory and reports missing paths", () => {
    expect(run("cd projects").cwd).toBe(`${HOME}/projects`);
    const missing = run("cd nowhere");
    expect(missing.ok).toBe(false);
    expect(missing.cwd).toBe(HOME);
  });

  it("pipes output between commands", () => {
    expect(output("ls projects | wc -l").trim()).toBe(String(repos.length));
    expect(output("cat about.md | grep -i github")).toContain(
      "github.com/vincenzo-afk"
    );
  });

  it("runs every command without arguments and never throws", () => {
    for (const name of Object.keys(commands)) {
      expect(() => run(name), name).not.toThrow();
    }
  });

  it("keeps visitor text as data", () => {
    expect(output("echo <img src=x onerror=alert(1)>")).toContain("<img");
    expect(run("constructor").ok).toBe(false);
    expect(run("__proto__").ok).toBe(false);
    expect(run("calc process.exit()").ok).toBe(false);
    expect(() => run("grep '(' about.md")).not.toThrow();
  });

  it("returns config changes as effects and rejects bad values", () => {
    expect(run("config set theme dracula").effects).toEqual([
      { type: "config", changes: { theme: "dracula" } },
    ]);
    const bad = run("config set termSize 900");
    expect(bad.ok).toBe(false);
    expect(bad.effects).toEqual([]);
    expect(run("preset nord").effects).toEqual([
      { type: "preset", id: "nord" },
    ]);
  });

  it("opens apps by name", () => {
    expect(run("thunar").effects).toContainEqual(
      expect.objectContaining({ type: "openApp", app: "files" })
    );
  });

  it("completes commands and paths", () => {
    expect(JSON.stringify(complete("neof", context))).toContain("neofetch");
    expect(JSON.stringify(complete("cat abo", context))).toContain("about.md");
  });
});
