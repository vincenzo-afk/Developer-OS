// File management, process, network and package commands.
import { identity } from "@/data/portfolio";
import {
  canWrite,
  copyPath,
  HOME,
  joinPath,
  lookup,
  makeDir,
  movePath,
  nameOf,
  parentOf,
  removePath,
  resetFiles,
  resolvePath,
  VfsError,
  writeFile,
  type VfsNode,
} from "./vfs";
import {
  fail,
  filterLines,
  linesOf,
  readInput,
  row,
  text,
  tone,
  type Command,
  type Input,
  type Line,
  type Output,
  type Process,
} from "./shellTypes";

const none: Output = {};

/** Runs a file change for each path and reports failures as Linux would. */
function each(
  paths: string[],
  describe: (path: string) => string,
  change: (path: string) => void
): Output {
  const errors: Line[] = [];
  for (const path of paths) {
    try {
      change(path);
    } catch (error) {
      if (!(error instanceof VfsError)) throw error;
      errors.push([tone("bad", `${describe(path)}: ${error.message}`)]);
    }
  }
  return errors.length ? { lines: errors, ok: false, error: true } : none;
}

export const sizeOf = (node: VfsNode): number =>
  node.type === "file"
    ? new TextEncoder().encode(node.content).length
    : Array.from(node.children.values()).reduce(
        (sum, child) => sum + sizeOf(child),
        0
      );
export const human = (bytes: number) =>
  bytes < 1024
    ? `${bytes}`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)}K`
      : bytes < 1024 ** 3
        ? `${(bytes / 1024 ** 2).toFixed(1)}M`
        : `${(bytes / 1024 ** 3).toFixed(1)}G`;

function transfer(
  name: "cp" | "mv",
  { args, flags, root, context }: Input
): Output {
  if (args.length < 2) return fail(`usage: ${name} SOURCE... DESTINATION`);
  const target = resolvePath(context.cwd, args[args.length - 1]);
  const intoFolder = lookup(target)?.type === "dir";
  const sources = args.slice(0, -1);
  if (sources.length > 1 && !intoFolder) {
    return fail(`${name}: target '${args.at(-1)}' is not a directory`);
  }
  return each(
    sources,
    path => `${name}: '${path}'`,
    path => {
      const from = resolvePath(context.cwd, path);
      if (name === "cp" && lookup(from)?.type === "dir") {
        if (!flags.has("r") && !flags.has("R") && !flags.has("a")) {
          throw new VfsError("Is a directory (use cp -r)");
        }
      }
      const to = intoFolder ? joinPath(target, nameOf(from)) : target;
      (name === "cp" ? copyPath : movePath)(from, to, root);
    }
  );
}

/** Spells out ranges such as a-z. */
const characters = (set: string) =>
  set.replace(/(.)-(.)/g, (all, first: string, last: string) => {
    const start = first.charCodeAt(0);
    const count = last.charCodeAt(0) - start + 1;
    return count > 0
      ? Array.from({ length: count }, (_, at) =>
          String.fromCharCode(start + at)
        ).join("")
      : all;
  });

/** Reads "-n 5", "-n5" or a bare "-5". */
function option(raw: string[], letter: string) {
  const at = raw.findIndex(word => word.startsWith(`-${letter}`));
  if (at < 0) return undefined;
  return raw[at].length > 2 ? raw[at].slice(2) : raw[at + 1];
}

export const elapsed = (ms: number) => {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return [seconds / 3600, (seconds / 60) % 60, seconds % 60]
    .map(value => String(Math.floor(value)).padStart(2, "0"))
    .join(":");
};
export const processLine = (item: Process, now: number) =>
  `${String(item.pid).padStart(6)} ${item.user.padEnd(9)}${elapsed(now - item.since)}  ${item.command}`;

/** Browser memory, where the browser reports it. */
export function memory() {
  const heap = (
    globalThis.performance as
      | { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }
      | undefined
  )?.memory;
  return heap
    ? { used: heap.usedJSHeapSize, total: heap.jsHeapSizeLimit }
    : null;
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>(resolve => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

const webAddress = (value: string) =>
  /^https?:\/\//i.test(value) ? value : `https://${value}`;

async function download(name: string, url: string, input: Input) {
  if (!input.context.fetchPage) {
    return fail(`${name}: (6) Could not resolve host: no network`);
  }
  try {
    return await input.context.fetchPage(webAddress(url));
  } catch (error) {
    return fail(`${name}: ${(error as Error).message}`);
  }
}

// Extra packages that apt can add. Installed ones live in /usr/bin.
export const packages: Record<string, { about: string; run: Command["run"] }> =
  {
    cowsay: {
      about: "configurable talking cow",
      run: ({ args, stdin }) => {
        const words = (args.join(" ") || stdin?.join(" ") || "moo").slice(
          0,
          200
        );
        const edge = "-".repeat(words.length + 2);
        return {
          lines: text(
            ` ${edge}\n< ${words} >\n ${edge}\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||`
          ),
        };
      },
    },
    fortune: {
      about: "a line from Bharani's notes",
      run: () => {
        const lines = [
          identity.philosophy,
          identity.objective,
          identity.research.current_question,
        ];
        return { lines: text(lines[Math.floor(Math.random() * lines.length)]) };
      },
    },
  };
const isInstalled = (name: string) => Boolean(lookup(`/usr/bin/${name}`));
export const packageCommand = (name: string): Command | undefined =>
  Object.hasOwn(packages, name) && isInstalled(name)
    ? {
        usage: name,
        about: packages[name].about,
        group: "system",
        run: packages[name].run,
      }
    : undefined;

async function apt({ args, root, emit, signal }: Input): Promise<Output> {
  const [action, ...names] = args;
  if (action === "list" || action === "search") {
    return {
      lines: Object.entries(packages).map(([name, item]) => [
        tone("good", name),
        `/portfolio-rolling ${isInstalled(name) ? "[installed] " : ""}- ${item.about}`,
      ]),
    };
  }
  if (!["install", "remove", "update", "upgrade"].includes(action)) {
    return fail("usage: apt [list | update | install NAME | remove NAME]");
  }
  if (!root) {
    return fail(
      "E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock, are you root?"
    );
  }
  emit(["Reading package lists... Done"]);
  if (action === "update" || action === "upgrade") {
    return { lines: text("All packages are up to date.") };
  }
  for (const name of names) {
    if (!Object.hasOwn(packages, name)) {
      return fail(
        `E: Unable to locate package ${name}\nTry apt list to see what is available.`
      );
    }
    if (isInstalled(name) === (action === "install")) {
      emit([
        action === "install"
          ? `${name} is already the newest version.`
          : `Package '${name}' is not installed, so not removed`,
      ]);
      continue;
    }
    emit([`${action === "install" ? "Unpacking" : "Removing"} ${name} ...`]);
    await wait(400, signal);
    if (signal.aborted) return { ok: false };
    if (action === "remove") removePath(`/usr/bin/${name}`, true);
    else {
      writeFile(`/usr/bin/${name}`, `# ${packages[name].about}`, true);
      emit([`Setting up ${name} ...`]);
    }
  }
  return none;
}

export const systemCommands: Record<string, Command> = {
  touch: {
    usage: "touch FILE...",
    about: "Create empty files, or update their time",
    group: "files",
    run: ({ args, root, context }) =>
      args.length
        ? each(
            args,
            path => `touch: cannot touch '${path}'`,
            path => {
              const at = resolvePath(context.cwd, path);
              const node = lookup(at);
              if (node?.type !== "dir")
                writeFile(at, node?.content ?? "", root);
            }
          )
        : fail("touch: missing file operand"),
  },
  mkdir: {
    usage: "mkdir [-p] DIR...",
    about: "Create directories",
    group: "files",
    run: ({ args, flags, root, context }) =>
      args.length
        ? each(
            args,
            path => `mkdir: cannot create directory '${path}'`,
            path => {
              const at = resolvePath(context.cwd, path);
              if (!flags.has("p")) return makeDir(at, root);
              at.split("/")
                .slice(1)
                .reduce((parent, name) => {
                  const next = joinPath(parent, name);
                  const node = lookup(next);
                  if (node?.type === "file") throw new VfsError("File exists");
                  if (!node) makeDir(next, root);
                  return next;
                }, "/");
            }
          )
        : fail("mkdir: missing operand"),
  },
  rm: {
    usage: "rm [-rf] PATH...",
    about: "Delete files, or directories with -r",
    group: "files",
    run: ({ args, flags, root, context }) => {
      if (!args.length) return fail("rm: missing operand");
      return each(
        args,
        path => `rm: cannot remove '${path}'`,
        path => {
          const at = resolvePath(context.cwd, path);
          const node = lookup(at);
          if (!node && flags.has("f")) return;
          if (at === "/") {
            throw new VfsError("it is dangerous to operate recursively on '/'");
          }
          if (node?.type === "dir" && !flags.has("r") && !flags.has("R")) {
            throw new VfsError("Is a directory");
          }
          removePath(at, root);
        }
      );
    },
  },
  rmdir: {
    usage: "rmdir DIR...",
    about: "Delete empty directories",
    group: "files",
    run: ({ args, root, context }) =>
      each(
        args,
        path => `rmdir: failed to remove '${path}'`,
        path => {
          const at = resolvePath(context.cwd, path);
          const node = lookup(at);
          if (node?.type === "file") throw new VfsError("Not a directory");
          if (node?.type === "dir" && node.children.size) {
            throw new VfsError("Directory not empty");
          }
          removePath(at, root);
        }
      ),
  },
  cp: {
    usage: "cp [-r] SOURCE... DESTINATION",
    about: "Copy files and directories",
    group: "files",
    run: input => transfer("cp", input),
  },
  mv: {
    usage: "mv SOURCE... DESTINATION",
    about: "Move or rename",
    group: "files",
    run: input => transfer("mv", input),
  },
  nano: {
    usage: "nano FILE",
    about: "Edit a file in the terminal",
    group: "files",
    run: ({ args, root, context }) => {
      if (!args[0]) return fail("usage: nano FILE");
      const path = resolvePath(context.cwd, args[0]);
      if (lookup(path)?.type === "dir") {
        return fail(`nano: ${args[0]}: Is a directory`);
      }
      if (root && !canWrite(path)) {
        return fail("nano: editing system files is not supported here");
      }
      return {
        effects: [{ type: "program", program: { kind: "nano", path } }],
      };
    },
  },
  less: {
    usage: "less [FILE]",
    about: "Read text one screen at a time",
    group: "files",
    run: input => {
      const source = readInput("less", input);
      if ("error" in source) return fail(source.error);
      return {
        effects: [
          {
            type: "program",
            program: {
              kind: "pager",
              title: input.args[0] ?? "(standard input)",
              lines: source.lines.map(line => [line]),
            },
          },
        ],
      };
    },
  },
  tee: {
    usage: "tee [-a] FILE",
    about: "Write piped text to a file and the screen",
    group: "files",
    run: ({ args, flags, stdin, root, context }) => {
      const body = (stdin ?? []).map(line => `${line}\n`).join("");
      const result = each(
        args,
        path => `tee: ${path}`,
        path => {
          const at = resolvePath(context.cwd, path);
          const node = lookup(at);
          const before =
            flags.has("a") && node?.type === "file" ? node.content : "";
          writeFile(at, before + body, root);
        }
      );
      return result.error
        ? result
        : { lines: (stdin ?? []).map(line => [line]) };
    },
  },
  uniq: {
    usage: "uniq [-c] [FILE]",
    about: "Drop repeated neighbouring lines",
    group: "files",
    run: input =>
      filterLines("uniq", lines => {
        const groups: [string, number][] = [];
        for (const line of lines) {
          const last = groups.at(-1);
          if (last?.[0] === line) last[1] += 1;
          else groups.push([line, 1]);
        }
        return groups.map(([line, count]) =>
          input.flags.has("c") ? `${String(count).padStart(7)} ${line}` : line
        );
      })(input),
  },
  cut: {
    usage: "cut -d CHAR -f NUMBER [FILE]",
    about: "Print one column of each line",
    group: "files",
    literal: true,
    run: input => {
      const field = Number(option(input.raw, "f"));
      const separator = option(input.raw, "d") ?? "\t";
      if (!Number.isInteger(field) || field < 1) {
        return fail("usage: cut -d CHAR -f NUMBER [FILE]");
      }
      const last = input.raw.at(-1) ?? "";
      const files = input.raw.filter(
        (word, index) =>
          !word.startsWith("-") && !/^-[df]$/.test(input.raw[index - 1] ?? "")
      );
      return filterLines("cut", lines =>
        lines.map(line => line.split(separator)[field - 1] ?? "")
      )({ ...input, args: files.includes(last) ? files : [] });
    },
  },
  tr: {
    usage: "tr [-d] SET1 [SET2]",
    about: "Swap or delete characters in piped text",
    group: "files",
    run: ({ args, flags, stdin }) => {
      const [from, to] = args.map(characters);
      const remove = flags.has("d");
      if (!from || (!remove && !to)) return fail("usage: tr [-d] SET1 [SET2]");
      const swap = (letter: string) => {
        const at = from.indexOf(letter);
        if (at < 0) return letter;
        return remove ? "" : to[Math.min(at, to.length - 1)];
      };
      return {
        lines: (stdin ?? []).map(line => [Array.from(line, swap).join("")]),
      };
    },
  },
  rev: {
    usage: "rev [FILE]",
    about: "Reverse each line",
    group: "files",
    run: filterLines("rev", lines =>
      lines.map(line => Array.from(line).reverse().join(""))
    ),
  },
  basename: {
    usage: "basename PATH",
    about: "The last part of a path",
    group: "files",
    run: ({ args }) =>
      args[0]
        ? { lines: text(nameOf(args[0].replace(/\/+$/, "")) || "/") }
        : fail("usage: basename PATH"),
  },
  dirname: {
    usage: "dirname PATH",
    about: "A path without its last part",
    group: "files",
    run: ({ args }) =>
      args[0]
        ? {
            lines: text(
              args[0].includes("/")
                ? parentOf(args[0].replace(/\/+$/, ""))
                : "."
            ),
          }
        : fail("usage: dirname PATH"),
  },
  sed: {
    usage: "sed s/OLD/NEW/[g] [FILE]",
    about: "Replace plain text in each line",
    group: "files",
    run: input => {
      const [script = "", ...args] = input.args;
      const separator = script[1];
      const [kind, from, to, how] = script.split(separator || "/");
      if (kind !== "s" || !from || to === undefined || how === undefined) {
        return fail("usage: sed s/OLD/NEW/[g] [FILE]");
      }
      return filterLines("sed", lines =>
        lines.map(line =>
          how.includes("g")
            ? line.split(from).join(to)
            : line.replace(from, () => to)
        )
      )({ ...input, args });
    },
  },
  stat: {
    usage: "stat FILE",
    about: "Show a file's size and time",
    group: "files",
    run: ({ args, context }) => {
      const path = resolvePath(context.cwd, args[0] ?? ".");
      const node = lookup(path);
      if (!node) {
        return fail(
          `stat: cannot stat '${args[0]}': No such file or directory`
        );
      }
      return {
        lines: [
          row("File", path, 10),
          row("Type", node.type === "dir" ? "directory" : "regular file", 10),
          row("Size", `${sizeOf(node)} bytes`, 10),
          row("Modified", node.mtime ?? "part of the original image", 10),
          row("Access", canWrite(path) ? "read and write" : "read-only", 10),
        ],
      };
    },
  },
  du: {
    usage: "du [-h] [PATH]",
    about: "Space used by a directory",
    group: "files",
    run: ({ args, flags, context }) => {
      const node = lookup(resolvePath(context.cwd, args[0] ?? "."));
      if (!node) return fail(`du: ${args[0]}: No such file or directory`);
      const size = sizeOf(node);
      return {
        lines: text(
          `${flags.has("h") ? human(size) : Math.ceil(size / 1024)}\t${args[0] ?? "."}`
        ),
      };
    },
  },
  df: {
    usage: "df",
    about: "Storage this browser gives the site",
    group: "system",
    run: async () => {
      const estimate = await globalThis.navigator?.storage?.estimate?.();
      if (!estimate?.quota) return fail("df: this browser does not say");
      const { quota, usage = 0 } = estimate;
      return {
        lines: [
          [tone("bold", "Filesystem      Size   Used  Avail  Mounted on")],
          [
            `browser     ${human(quota).padStart(8)}${human(usage).padStart(7)}${human(quota - usage).padStart(7)}  ${HOME}`,
          ],
        ],
      };
    },
  },
  sh: {
    usage: "sh FILE",
    about: "Run a file of commands",
    group: "system",
    // runShell handles this one, because it needs the interpreter itself.
    run: () => fail("usage: sh FILE"),
  },
  ps: {
    usage: "ps",
    about: "List running programs",
    group: "system",
    run: ({ context }) => ({
      lines: [
        [tone("bold", "   PID USER     ELAPSED   COMMAND")],
        ...(context.processes ?? []).map(
          (item): Line => [processLine(item, context.now.getTime())]
        ),
      ],
    }),
  },
  top: {
    usage: "top",
    about: "Watch running programs. Press q to quit",
    group: "system",
    run: () => ({ effects: [{ type: "program", program: { kind: "top" } }] }),
  },
  kill: {
    usage: "kill PID...",
    about: "Close a program by its number",
    group: "system",
    run: ({ args, context }) => {
      const ids = args.filter(word => !word.startsWith("-"));
      if (!ids.length) return fail("usage: kill PID...");
      const output: Output = { lines: [], effects: [] };
      for (const id of ids) {
        const found = context.processes?.find(item => String(item.pid) === id);
        if (found?.windowId) {
          output.effects!.push({ type: "closeWindow", id: found.windowId });
        } else {
          output.ok = false;
          output.error = true;
          output.lines!.push([
            tone(
              "bad",
              `kill: kill ${id} failed: ${found ? "operation not permitted" : "no such process"}`
            ),
          ]);
        }
      }
      return output;
    },
  },
  killall: {
    usage: "killall NAME",
    about: "Close every window of a program",
    group: "system",
    run: ({ args, context }) => {
      const found = (context.processes ?? []).filter(
        item => item.windowId && item.command.split(" ")[0] === args[0]
      );
      return found.length
        ? {
            effects: found.map(item => ({
              type: "closeWindow" as const,
              id: item.windowId!,
            })),
          }
        : fail(`${args[0] ?? ""}: no process found`);
    },
  },
  free: {
    usage: "free",
    about: "Memory this page uses, where the browser reports it",
    group: "system",
    run: () => {
      const heap = memory();
      return heap
        ? {
            lines: [
              [tone("bold", "           total     used     free")],
              [
                `Mem:    ${human(heap.total).padStart(8)} ${human(heap.used).padStart(8)} ${human(heap.total - heap.used).padStart(8)}`,
              ],
            ],
          }
        : fail("free: this browser does not report memory use");
    },
  },
  id: {
    usage: "id",
    about: "Your user and group",
    group: "system",
    run: ({ root }) => ({
      lines: text(
        root
          ? "uid=0(root) gid=0(root) groups=0(root)"
          : "uid=1000(bharani) gid=1000(bharani) groups=1000(bharani),27(sudo)"
      ),
    }),
  },
  hostname: {
    usage: "hostname",
    about: "This machine's name",
    group: "system",
    run: () => {
      const node = lookup("/etc/hostname");
      return {
        lines: text(node?.type === "file" ? node.content.trim() : "kali"),
      };
    },
  },
  env: {
    usage: "env",
    about: "List variables",
    group: "system",
    run: ({ context }) => ({
      lines: Object.entries(context.session?.env ?? {}).map(([name, value]) => [
        `${name}=${value}`,
      ]),
    }),
  },
  export: {
    usage: "export NAME=VALUE",
    about: "Set a variable",
    group: "system",
    literal: true,
    run: ({ raw, context }) => {
      for (const word of raw) {
        const [, name, value] =
          /^([A-Za-z_]\w*)(?:=([\s\S]*))?$/.exec(word) ?? [];
        if (!name) return fail(`export: not valid in this context: ${word}`);
        if (value !== undefined && context.session) {
          context.session.env[name] = value;
        }
      }
      return none;
    },
  },
  alias: {
    usage: "alias [NAME='COMMAND']",
    about: "List or create shortcuts",
    group: "system",
    literal: true,
    run: ({ raw, context }) => {
      const list = context.session?.aliases ?? {};
      if (!raw.length) {
        return {
          lines: Object.entries(list).map(([name, value]) => [
            `${name}='${value}'`,
          ]),
        };
      }
      const [, name, value] = /^([\w.-]+)=([\s\S]+)$/.exec(raw[0]) ?? [];
      if (!name) return fail("usage: alias NAME='COMMAND'");
      list[name] = value;
      return none;
    },
  },
  sleep: {
    usage: "sleep SECONDS",
    about: "Wait. Ctrl+C stops it",
    group: "system",
    run: async ({ args, signal }) => {
      const seconds = Number(args[0]);
      if (!(seconds >= 0)) return fail("usage: sleep SECONDS");
      await wait(Math.min(seconds, 3600) * 1000, signal);
      return { ok: !signal.aborted };
    },
  },
  seq: {
    usage: "seq [FIRST] LAST",
    about: "Count",
    group: "system",
    run: ({ args }) => {
      const numbers = args.map(Number);
      const last = numbers.at(-1) ?? NaN;
      const first = numbers.length > 1 ? numbers[0] : 1;
      if (!Number.isInteger(first) || !Number.isInteger(last)) {
        return fail("usage: seq [FIRST] LAST");
      }
      return {
        lines: Array.from(
          { length: Math.max(0, Math.min(1000, last - first + 1)) },
          (_, index) => [String(first + index)]
        ),
      };
    },
  },
  true: {
    usage: "true",
    about: "Succeed",
    group: "system",
    run: () => ({ ok: true }),
  },
  false: {
    usage: "false",
    about: "Fail",
    group: "system",
    run: () => ({ ok: false }),
  },
  apt: {
    usage: "apt [list|install|remove] NAME",
    about: "Add small extras. Needs sudo",
    group: "system",
    run: apt,
  },
  "reset-home": {
    usage: "reset-home",
    about: "Restore the original files and restart",
    group: "system",
    run: () => {
      resetFiles();
      return { effects: [{ type: "power", action: "restart" }] };
    },
  },
  reboot: {
    usage: "reboot",
    about: "Restart the desktop",
    group: "system",
    run: () => ({ effects: [{ type: "power", action: "restart" }] }),
  },
  logout: {
    usage: "logout",
    about: "Close everything and log out",
    group: "system",
    run: () => ({ effects: [{ type: "power", action: "logout" }] }),
  },
  su: {
    usage: "sudo su",
    about: "Become root until exit",
    group: "system",
    run: ({ root }) =>
      root ? {} : fail("su: Authentication failure (try sudo su)"),
  },
  who: {
    usage: "who",
    about: "Who is logged in",
    group: "system",
    run: ({ context }) => {
      const since = new Date(context.now.getTime() - context.uptime);
      return {
        lines: text(
          `bharani  tty7         ${since.toISOString().slice(0, 16).replace("T", " ")} (:0)`
        ),
      };
    },
  },
  "notify-send": {
    usage: "notify-send TITLE [TEXT]",
    about: "Show a desktop notification",
    group: "desktop",
    literal: true,
    run: ({ raw: [title, ...body] }) =>
      title
        ? { effects: [{ type: "notify", title, body: body.join(" ") }] }
        : fail("usage: notify-send TITLE [TEXT]"),
  },
  "kali-undercover": {
    usage: "kali-undercover",
    about: "Disguise the desktop as an office PC, or change back",
    group: "desktop",
    run: () => ({ effects: [{ type: "undercover" }] }),
  },
  dmesg: {
    usage: "dmesg",
    about: "Show the boot log",
    group: "system",
    run: input => {
      const log = readInput("dmesg", { ...input, args: ["/var/log/boot.log"] });
      return "error" in log
        ? fail(log.error)
        : { lines: log.lines.map(line => [line]) };
    },
  },
  poweroff: {
    usage: "poweroff",
    about: "Turn the desktop off",
    group: "system",
    run: () => ({ effects: [{ type: "power", action: "off" }] }),
  },
  curl: {
    usage: "curl [-I] [-o FILE] URL",
    about: "Fetch a public web address",
    group: "network",
    literal: true,
    run: async input => {
      const { raw } = input;
      const save = raw.includes("-o") ? option(raw, "o") : undefined;
      const url = raw.find(word => !word.startsWith("-") && word !== save);
      if (!url) return fail("curl: try 'curl https://example.com'");
      const page = await download("curl", url, input);
      if (!("body" in page)) return page;
      const head = [
        `HTTP/1.1 ${page.status} ${page.statusText}`,
        ...page.headers.map(([name, value]) => `${name}: ${value}`),
      ];
      const body = raw.includes("-I")
        ? head
        : [...(raw.includes("-i") ? [...head, ""] : []), ...linesOf(page.body)];
      if (save === undefined) return { lines: body.map(line => [line]) };
      return each(
        [save],
        path => `curl: (23) ${path}`,
        path =>
          writeFile(
            resolvePath(input.context.cwd, path),
            `${body.join("\n")}\n`,
            input.root
          )
      );
    },
  },
  wget: {
    usage: "wget URL",
    about: "Save a public web address as a file",
    group: "network",
    run: async input => {
      const url = input.args[0];
      if (!url) return fail("wget: missing URL");
      input.emit([`Connecting to ${url} ...`]);
      const page = await download("wget", url, input);
      if (!("body" in page)) return page;
      const name = nameOf(new URL(page.url).pathname) || "index.html";
      const result = each(
        [name],
        path => path,
        path =>
          writeFile(resolvePath(input.context.cwd, path), page.body, input.root)
      );
      return result.error
        ? result
        : {
            lines: [
              [`HTTP ${page.status}, saved ${page.body.length} characters`],
              [tone("good", `'${name}' saved`)],
            ],
          };
    },
  },
  ping: {
    usage: "ping [-c COUNT] HOST",
    about: "Time real web round trips to a host",
    group: "network",
    literal: true,
    run: async ({ raw, emit, signal }) => {
      const count = Math.min(
        20,
        Math.max(1, Number(option(raw, "c") ?? 4) || 4)
      );
      const host = raw
        .filter((word, at) => !word.startsWith("-") && raw[at - 1] !== "-c")[0]
        ?.replace(/^https?:\/\//, "")
        .replace(/\/.*$/, "");
      if (!host || !/^[\w.-]+$/.test(host))
        return fail("usage: ping [-c COUNT] HOST");
      emit([`PING ${host} over HTTPS (browsers cannot send ICMP)`]);
      const times: number[] = [];
      let sent = 0;
      while (sent < count && !signal.aborted) {
        if (sent) await wait(1000, signal);
        if (signal.aborted) break;
        sent += 1;
        const start = performance.now();
        try {
          await fetch(`https://${host}/favicon.ico?${start}`, {
            mode: "no-cors",
            cache: "no-store",
            referrerPolicy: "no-referrer",
            signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
          });
          times.push(performance.now() - start);
          emit([
            `reply from ${host}: seq=${sent} time=${times.at(-1)!.toFixed(1)} ms`,
          ]);
        } catch {
          if (!signal.aborted)
            emit([tone("bad", `no reply from ${host}: seq=${sent}`)]);
        }
      }
      emit([`--- ${host} statistics ---`]);
      emit([
        `${sent} sent, ${times.length} received${
          times.length
            ? `, min/avg/max ${Math.min(...times).toFixed(1)}/${(times.reduce((a, b) => a + b, 0) / times.length).toFixed(1)}/${Math.max(...times).toFixed(1)} ms`
            : ""
        }`,
      ]);
      return { ok: times.length > 0 };
    },
  },
  dig: {
    usage: "dig HOST [TYPE]",
    about: "Look up DNS records through Cloudflare",
    group: "network",
    run: async ({ args, signal }) => {
      const [host, type = "A"] = args;
      if (!host) return fail("usage: dig HOST [TYPE]");
      try {
        const response = await fetch(
          `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${encodeURIComponent(type.toUpperCase())}`,
          { headers: { accept: "application/dns-json" }, signal }
        );
        const data = (await response.json()) as {
          Answer?: { name: string; TTL: number; data: string }[];
        };
        return data.Answer?.length
          ? {
              lines: data.Answer.map(item => [
                `${item.name}\t${item.TTL}\tIN\t${item.data}`,
              ]),
            }
          : { lines: text("no records found"), ok: false };
      } catch {
        return fail("dig: no servers could be reached");
      }
    },
  },
};
