import { describe, expect, it } from "vitest";
import { repos, snapshotTotals } from "@/data/portfolio";
import { defaults } from "./config";
import {
  commands,
  complete,
  newSession,
  plain,
  runShell,
  type ShellContext,
} from "./shell";
import { createProcessTable } from "./processes";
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
const run = async (line: string, extra: Partial<ShellContext> = {}) =>
  runShell(line, { ...context, ...extra });
const output = async (line: string, extra: Partial<ShellContext> = {}) =>
  (await run(line, extra)).lines.map(plain).join("\n");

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
  it("changes directory and reports missing paths", async () => {
    expect((await run("cd projects")).cwd).toBe(`${HOME}/projects`);
    const missing = await run("cd nowhere");
    expect(missing.ok).toBe(false);
    expect(missing.cwd).toBe(HOME);
    expect(await output("cd /etc && cd - && pwd")).toContain(HOME);
  });

  it("pipes output between commands", async () => {
    expect((await output("ls projects | wc -l")).trim()).toBe(
      String(repos.length)
    );
    expect(await output("cat about.md | grep -i github")).toContain(
      "github.com/vincenzo-afk"
    );
    expect(await output("seq 3 | sort -rn | head -n 1")).toBe("3");
  });

  it("runs every command without arguments and never throws", async () => {
    for (const name of Object.keys(commands)) {
      if (name === "reset-home") continue;
      await expect(run(name), name).resolves.toBeTruthy();
    }
  });

  it("keeps visitor text as data", async () => {
    expect(await output("echo '<img src=x onerror=alert(1)>'")).toContain(
      "<img"
    );
    for (const line of [
      "constructor",
      "__proto__",
      "sudo __proto__",
      "calc process.exit()",
      "echo 'open quote",
      "| wc",
    ]) {
      expect((await run(line)).ok, line).toBe(false);
    }
    await expect(run("grep '(' about.md")).resolves.toBeTruthy();
    expect(await output("echo $constructor$__proto__.")).toBe(".");
  });

  it("returns config changes as effects and rejects bad values", async () => {
    expect((await run("config set theme dracula")).effects).toEqual([
      { type: "config", changes: { theme: "dracula" } },
    ]);
    const bad = await run("config set termSize 900");
    expect(bad.ok).toBe(false);
    expect(bad.effects).toEqual([]);
    expect((await run("preset nord")).effects).toEqual([
      { type: "preset", id: "nord" },
    ]);
  });

  it("opens apps by name", async () => {
    expect((await run("thunar")).effects).toContainEqual(
      expect.objectContaining({ type: "openApp", app: "files" })
    );
  });

  it("completes commands and paths", () => {
    expect(JSON.stringify(complete("neof", context))).toContain("neofetch");
    expect(JSON.stringify(complete("cat abo", context))).toContain("about.md");
    expect(complete("ls && cat abo", context).line).toBe("ls && cat about.md ");
  });
});

describe("shell language", () => {
  it("changes files like a real system", async () => {
    const session = newSession();
    const go = (line: string) => output(line, { session });
    expect(await go("mkdir -p t/a && echo one > t/a/x.txt")).toBe("");
    await go("echo two >> t/a/x.txt; cp -r t/a t/b; mv t/b/x.txt t/b/y.md");
    expect(await go("cat t/b/y.md")).toBe("one\ntwo");
    expect(await go("cat t/a/x.txt | wc -l")).toMatch(/^\s*2$/);
    expect(await go("ls t/a/*.txt")).toContain("x.txt");
    expect(await go("rm t")).toContain("Is a directory");
    await go("rm -r t");
    expect(lookup(`${HOME}/t`)).toBeNull();
  });

  it("protects the system", async () => {
    expect(await output("echo x > /etc/passwd")).toContain("permission denied");
    expect(await output("sudo rm -rf /")).toContain("dangerous");
    expect((await run("rm -rf ~")).ok).toBe(false);
    expect(lookup(HOME)?.type).toBe("dir");
    expect(await output("sudo whoami")).toBe("root");
  });

  it("handles variables, quoting, substitution and status", async () => {
    const session = newSession();
    const go = (line: string) => output(line, { session });
    await go("NAME=Kali; export OTHER='a b'");
    expect(await go(`echo "$NAME ${"$"}{OTHER}" '$NAME'`)).toBe(
      "Kali a b $NAME"
    );
    expect(await go("echo $(echo in | tr a-z A-Z)")).toBe("IN");
    expect(await go("false || echo no; echo $?")).toBe("no\n0");
    expect(await go("false && echo no; echo $?")).toBe("1");
    await go("alias hi='echo hello'");
    expect(await go("hi there")).toBe("hello there");
    expect(await go("cat nope 2> /dev/null; echo done")).toBe("done");
  });

  it("runs scripts, but not for ever", async () => {
    expect(await output("sh hello.sh")).toContain("Hello from bharani on kali");
    const looped = await output("echo 'sh loop.sh' > loop.sh; sh loop.sh");
    expect(looped).toContain("maximum nesting depth");
    await run("rm loop.sh");
  });

  it("stops when interrupted", async () => {
    const controller = new AbortController();
    const waiting = runShell("sleep 30; echo late", context, {
      signal: controller.signal,
    });
    controller.abort();
    const result = await waiting;
    expect(result.lines).toEqual([]);
    expect(result.ok).toBe(false);
  });

  it("becomes root and comes back", async () => {
    const session = newSession();
    const go = (line: string) => output(line, { session });
    expect((await run("su")).ok).toBe(false);
    await go("sudo su");
    expect(await go("whoami; echo $USER")).toBe("root\nroot");
    expect((await run("exit", { session })).effects).toEqual([]);
    expect(await go("echo $USER")).toBe("bharani");
    expect((await run("exit", { session })).effects).toEqual([
      { type: "exit" },
    ]);
  });

  it("suggests a command for a typo", async () => {
    expect(await output("gerp x")).toContain("did you mean");
    expect(await output("cowsay x")).toContain("sudo apt install cowsay");
    expect(await output("zzzzqq")).toBe("zzzzqq: command not found");
  });

  it("lists and closes real windows", async () => {
    const processes = createProcessTable(0)(
      [{ id: "files-1", app: "files" }],
      () => "thunar"
    );
    const pid = processes.at(-1)!.pid;
    expect(await output("ps", { processes })).toContain("thunar");
    expect((await run(`kill ${pid}`, { processes })).effects).toEqual([
      { type: "closeWindow", id: "files-1" },
    ]);
    expect((await run("kill 1", { processes })).ok).toBe(false);
  });

  it("installs packages only as root", async () => {
    expect((await run("apt install cowsay")).ok).toBe(false);
    expect((await run("cowsay hi")).ok).toBe(false);
    await run("sudo apt install cowsay");
    expect(await output("cowsay hi")).toContain("< hi >");
    await run("sudo apt remove cowsay");
    expect((await run("cowsay hi")).ok).toBe(false);
  });

  it("fetches pages through the server", async () => {
    const fetchPage = async (url: string) => ({
      url,
      status: 200,
      statusText: "OK",
      headers: [["server", "test"]] as [string, string][],
      body: "<p>hi</p>\n",
    });
    expect(await output("curl example.com", { fetchPage })).toBe("<p>hi</p>");
    expect(await output("curl -I example.com", { fetchPage })).toContain(
      "server: test"
    );
    expect((await run("curl example.com")).ok).toBe(false);
  });
});
