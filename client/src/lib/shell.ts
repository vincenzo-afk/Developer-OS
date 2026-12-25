// The terminal's command interpreter. Commands return text plus a list of
// effects for the desktop to carry out. Visitor input is never evaluated as
// JavaScript; it only selects commands and files defined in this project.
import {
  findRepo,
  identity,
  missions,
  profile,
  repos,
  repoUrl,
  skills,
  socials,
  statusLabel,
  syncedAt,
} from "@/data/portfolio";
import { calculate, formatNumber } from "./calculate";
import {
  allowedValues,
  parseText,
  presets,
  schema,
  type ConfigKey,
} from "./config";
import { globToRegExp, parseLine, type Word } from "./shellSyntax";
import {
  packageCommand,
  packages,
  sizeOf,
  systemCommands,
} from "./shellSystem";
import {
  fail,
  filterLines,
  linesOf,
  plain,
  readInput,
  row,
  text,
  tone,
  type Command,
  type Effect,
  type Input,
  type Line,
  type Output,
  type Segment,
  type Session,
  type ShellContext,
  type ShellResult,
} from "./shellTypes";
import {
  canWrite,
  displayPath,
  HOME,
  joinPath,
  lookup,
  parentOf,
  projectPath,
  resolvePath,
  root as filesystem,
  VfsError,
  writeFile,
  type VfsNode,
} from "./vfs";

export * from "./shellTypes";

function lineCount({ args }: Input) {
  const at = args.findIndex(arg => /^\d+$/.test(arg));
  return at < 0 ? 10 : Number(args.splice(at, 1)[0]);
}

const nodeSize = (node: VfsNode) =>
  node.type === "file" ? sizeOf(node) : 4096;

const nodeName = (name: string, node: VfsNode): Segment =>
  node.type === "dir" ? tone("dir", name) : name;

function uptimeText(ms: number) {
  const minutes = Math.floor(ms / 60_000);
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

function repoLine(repo: (typeof repos)[number], width: number): Line {
  return [
    tone("bold", repo.name.padEnd(width)),
    tone(
      repo.status === "live"
        ? "good"
        : repo.status === "building"
          ? "warn"
          : "dim",
      statusLabel[repo.status].padEnd(11)
    ),
    tone("dim", `${repo.language.padEnd(12)}`),
    repo.description,
  ];
}

// Drawn for this project: a prompt inside a shield.
const LOGO = [
  "   ▄▄████████▄▄   ",
  " ▄██▀▀      ▀▀██▄ ",
  " ██            ██ ",
  " ██  ▀▄        ██ ",
  " ██    ▀▄      ██ ",
  " ██    ▄▀      ██ ",
  " ▀█▄ ▄▀   ▄▄▄ ▄█▀ ",
  "  ▀█▄        ▄█▀  ",
  "    ▀██▄  ▄██▀    ",
  "       ▀██▀       ",
];

export function neofetch(context: ShellContext): Line[] {
  const { totals, config } = context;
  const field = (name: string, value: string): Line => [
    tone("accent", name),
    `: ${value}`,
  ];
  const info: Line[] = [
    [tone("accent", "bharani"), "@", tone("accent", "kali")],
    [tone("dim", "────────────")],
    field("OS", "Developer OS, Kali-style web desktop"),
    field("Uptime", uptimeText(context.uptime)),
    field(
      "Packages",
      `${totals.publicRepos} (repos), ${totals.stars.toLocaleString("en")} stars`
    ),
    field("Shell", "zsh"),
    field("Theme", schema.theme.options[config.theme]),
    field(
      "Terminal",
      `${schema.termFont.options[config.termFont]} ${config.termSize}px`
    ),
    field("Role", profile.role),
    field("Building", identity.currently.building.split(" — ")[0]),
  ];
  return LOGO.map((art, index) => [
    tone("accent", art),
    "  ",
    ...(info[index] ?? []),
  ]);
}

const configKeys = Object.keys(schema) as ConfigKey[];

function configCommand({
  args,
  context,
}: Pick<Input, "args" | "context">): Output {
  const [action = "list", key, ...rest] = args;
  if (action === "reset") {
    return {
      lines: text("All preferences restored to their defaults."),
      effects: [{ type: "resetConfig" }],
    };
  }
  if (action === "list") {
    return {
      lines: configKeys.map(name => [
        tone("accent", name.padEnd(18)),
        String(context.config[name]).padEnd(16),
        tone("dim", allowedValues(name)),
      ]),
    };
  }
  if (action !== "get" && action !== "set") {
    return fail("usage: config [list | get KEY | set KEY VALUE | reset]");
  }
  const match = configKeys.find(
    name => name.toLowerCase() === key?.toLowerCase()
  );
  if (!match) {
    return fail(`config: unknown key: ${key ?? ""}. Try config list.`);
  }
  if (action === "get") return { lines: text(String(context.config[match])) };
  const value = parseText(match, rest.join(" "));
  if (value === undefined) {
    return fail(`config: ${match} accepts ${allowedValues(match)}`);
  }
  return {
    lines: [[tone("good", `${match} = ${value}`)]],
    effects: [{ type: "config", changes: { [match]: value } }],
  };
}

const pick =
  (key: "theme" | "wallpaper") =>
  ({ args, context }: Input): Output => {
    const options: Record<string, string> = schema[key].options;
    if (!args.length) {
      return {
        lines: Object.entries(options).map(([id, label]) => [
          id === context.config[key] ? tone("good", "* ") : "  ",
          tone("accent", id.padEnd(16)),
          label,
        ]),
      };
    }
    return configCommand({ args: ["set", key, args[0]], context });
  };

/** The permissions, owner, size and time columns of ls -l. */
function listing(node: VfsNode, path: string) {
  const mine = canWrite(path);
  const mode = `${node.type === "dir" ? "d" : "-"}r${mine ? "w" : "-"}${node.type === "dir" ? "x" : "-"}r-${node.type === "dir" ? "x" : "-"}r-${node.type === "dir" ? "x" : "-"}`;
  const owner = mine ? "bharani" : "root   ";
  const time = new Date(node.mtime ?? syncedAt);
  const when = `${time.toLocaleDateString("en", { month: "short" })} ${String(time.getDate()).padStart(2)} ${time.getFullYear()}`;
  return `${mode} ${owner} ${owner} ${String(nodeSize(node)).padStart(7)} ${when}  `;
}

export const commands: Record<string, Command> = {
  ...systemCommands,
  help: {
    usage: "help [COMMAND]",
    about: "List commands, or explain one",
    group: "system",
    run: ({ args }) => {
      const command = args[0];
      if (command) {
        return Object.hasOwn(commands, command)
          ? {
              lines: [
                [tone("bold", commands[command].usage)],
                [commands[command].about],
              ],
            }
          : fail(`help: no entry for ${command}`);
      }
      const groups = {
        portfolio: "Portfolio",
        desktop: "Desktop",
        files: "Files",
        network: "Network",
        system: "System",
      };
      return {
        lines: [
          ...Object.entries(groups).flatMap(([group, label]) => [
            [tone("bold", label)] as Line,
            ...Object.values(commands)
              .filter(item => item.group === group)
              .map(
                (item): Line => [
                  tone("accent", `  ${item.usage.padEnd(30)}`),
                  item.about,
                ]
              ),
          ]),
          [
            tone(
              "dim",
              "Works like zsh: a | b, a && b, a > file, *.md, $HOME, $(cmd). Tab completes, Ctrl+C stops."
            ),
          ],
        ],
      };
    },
  },
  which: {
    usage: "which COMMAND",
    about: "Show where a command lives",
    group: "system",
    run: ({ args, context }) => {
      const name = args[0] ?? "";
      const alias = context.session?.aliases[name];
      if (alias) return { lines: text(`${name}: aliased to ${alias}`) };
      return lookup(`/usr/bin/${name}`) || findApp(context, name)
        ? { lines: text(`/usr/bin/${name}`) }
        : fail(`${name} not found`);
    },
  },
  man: {
    usage: "man COMMAND",
    about: "Explain a command",
    group: "system",
    run: input =>
      input.args.length
        ? commands.help.run(input)
        : fail("What manual page do you want?"),
  },
  whoami: {
    usage: "whoami",
    about: "Who built this",
    group: "portfolio",
    run: ({ piped, root }) =>
      piped || root
        ? { lines: text(root ? "root" : "bharani") }
        : {
            lines: [
              ["bharani"],
              [tone("dim", `${profile.name}. ${profile.role}.`)],
            ],
          },
  },
  about: {
    usage: "about",
    about: "Short biography",
    group: "portfolio",
    run: input => commands.cat.run({ ...input, args: ["~/about.md"] }),
  },
  projects: {
    usage: "projects [FILTER]",
    about: "List repositories by name, language, category or status",
    group: "portfolio",
    run: ({ args }) => {
      const filter = args.join(" ").toLowerCase();
      const found = repos.filter(repo =>
        `${repo.name} ${repo.language} ${repo.category} ${statusLabel[repo.status]}`
          .toLowerCase()
          .includes(filter)
      );
      if (!found.length) return fail(`projects: nothing matches ${filter}`);
      const width = Math.min(
        30,
        Math.max(...found.map(repo => repo.name.length)) + 2
      );
      return { lines: found.map(repo => repoLine(repo, width)) };
    },
  },
  missions: {
    usage: "missions",
    about: "Flagship projects and their status",
    group: "portfolio",
    run: () => ({
      lines: missions.map(mission => [
        tone("dim", `${mission.id}  `),
        tone("bold", mission.name.padEnd(17)),
        tone(
          mission.status === "OPERATIONAL" ? "good" : "warn",
          mission.status.padEnd(14)
        ),
        mission.stack,
      ]),
    }),
  },
  skills: {
    usage: "skills",
    about: "Languages, frameworks and tools",
    group: "portfolio",
    run: () => ({
      lines: Object.entries(skills).map(([group, items]) =>
        row(group, items.join(", "), 17)
      ),
    }),
  },
  now: {
    usage: "now",
    about: "What is being built and studied",
    group: "portfolio",
    run: () => ({
      lines: Object.entries(identity.currently).map(([name, value]) =>
        row(name, value, 15)
      ),
    }),
  },
  stats: {
    usage: "stats",
    about: "GitHub totals",
    group: "portfolio",
    run: ({ context: { totals, totalsSource } }) => ({
      lines: [
        row("repositories", String(totals.publicRepos)),
        row("stars", totals.stars.toLocaleString("en")),
        row("followers", String(totals.followers)),
        row("forks", String(totals.forks)),
        row(
          "languages",
          totals.languages
            .slice(0, 6)
            .map(item => `${item.label} ${item.count}`)
            .join(", ")
        ),
        [
          tone(
            "dim",
            totalsSource === "live"
              ? "Live from api.github.com"
              : "GitHub is unreachable; showing the bundled snapshot"
          ),
        ],
      ],
    }),
  },
  socials: {
    usage: "socials",
    about: "Every public account",
    group: "portfolio",
    run: () => ({ lines: socials.map(([name, , url]) => row(name, url, 17)) }),
  },
  contact: {
    usage: "contact",
    about: "Email address and message form",
    group: "portfolio",
    run: () => ({
      lines: [
        ["Opening the message form. Email: ", tone("accent", profile.email)],
      ],
      effects: [{ type: "openApp", app: "contact" }],
    }),
  },
  open: {
    usage: "open PROJECT|APP|URL",
    about: "Open a project demo or source, an app, or a link",
    group: "desktop",
    run: ({ args, context }) => {
      const target = args.join(" ");
      if (!target) return fail("usage: open PROJECT|APP|URL");
      if (/^https?:\/\//i.test(target)) {
        return {
          lines: [[`Opening ${target}`]],
          effects: [{ type: "openUrl", url: target }],
        };
      }
      const repo = findRepo(target.replace(/\/$/, "").split("/").pop() ?? "");
      if (repo) {
        const url = repo.homepage ?? repoUrl(repo.name);
        return {
          lines: [[`Opening ${url}`]],
          effects: [{ type: "openUrl", url }],
        };
      }
      const app = findApp(context, target);
      if (app) {
        return {
          lines: [[`Starting ${app.title}`]],
          effects: [{ type: "openApp", app: app.id }],
        };
      }
      const path = resolvePath(context.cwd, target);
      const node = lookup(path);
      if (node) {
        const opener = node.type === "dir" ? "files" : "editor";
        return { effects: [{ type: "openApp", app: opener, target: path }] };
      }
      return fail(`open: ${target}: no such project, app or directory`);
    },
  },
  explore: {
    usage: "explore [PROJECT|DIR]",
    about: "Show a project or directory in the file manager",
    group: "desktop",
    run: ({ args, context }) => {
      const repo = findRepo(args.join(" "));
      const path = repo
        ? projectPath(repo.name)
        : resolvePath(context.cwd, args[0] ?? ".");
      if (lookup(path)?.type !== "dir") {
        return fail(`explore: ${args.join(" ")}: no such project or directory`);
      }
      return {
        lines: [[`Opening ${displayPath(path)}`]],
        effects: [{ type: "openApp", app: "files", target: path }],
      };
    },
  },
  apps: {
    usage: "apps",
    about: "List apps. Run one by typing its command",
    group: "desktop",
    run: ({ context }) => ({
      lines: context.apps.map(app => row(app.command, app.title)),
    }),
  },
  theme: {
    usage: "theme [NAME]",
    about: "List or switch colour themes",
    group: "desktop",
    run: pick("theme"),
  },
  wallpaper: {
    usage: "wallpaper [NAME]",
    about: "List or switch wallpapers",
    group: "desktop",
    run: pick("wallpaper"),
  },
  preset: {
    usage: "preset [NAME]",
    about: "List or apply complete desktop looks",
    group: "desktop",
    run: ({ args }) => {
      const id = args[0];
      if (!id) {
        return {
          lines: Object.entries(presets).map(([name, item]) => [
            tone("accent", name.padEnd(14)),
            item.note,
          ]),
        };
      }
      return Object.hasOwn(presets, id)
        ? {
            lines: [[tone("good", `Applied ${presets[id].label}.`)]],
            effects: [{ type: "preset", id }],
          }
        : fail(`preset: ${id}: not found`);
    },
  },
  config: {
    usage: "config [list|get|set|reset]",
    literal: true,
    about: "Read or change any preference",
    group: "desktop",
    run: configCommand,
  },
  "kali-undercover": {
    usage: "kali-undercover",
    about: "Toggle the office-PC disguise",
    group: "desktop",
    run: ({ context }) => ({
      effects: [
        {
          type: "preset",
          id: context.config.theme === "undercover" ? "kali" : "undercover",
        },
      ],
    }),
  },
  ls: {
    usage: "ls [-la] [PATH]",
    about: "List a directory",
    group: "files",
    run: ({ args, flags, piped, context }) => {
      const path = resolvePath(context.cwd, args[0] ?? ".");
      const node = lookup(path);
      if (!node) {
        return fail(
          `ls: cannot access '${args[0]}': No such file or directory`
        );
      }
      const entries: [string, VfsNode][] =
        node.type === "file"
          ? [[args[0], node]]
          : Array.from(node.children).filter(
              ([name]) => flags.has("a") || !name.startsWith(".")
            );
      if (flags.has("l")) {
        return {
          lines: entries.map(([name, item]) => [
            tone(
              "dim",
              listing(item, node.type === "file" ? path : joinPath(path, name))
            ),
            nodeName(name, item),
          ]),
        };
      }
      if (piped) return { lines: entries.map(([name]) => [name]) };
      return {
        lines: [
          entries.flatMap(([name, item], index) =>
            index ? ["  ", nodeName(name, item)] : [nodeName(name, item)]
          ),
        ],
      };
    },
  },
  cd: {
    usage: "cd [DIR]",
    about: "Change directory. cd - goes back",
    group: "files",
    run: ({ args, raw, context }) => {
      const previous = context.session?.env.OLDPWD;
      const path =
        raw[0] === "-" && previous
          ? previous
          : resolvePath(context.cwd, args[0] ?? "~");
      const node = lookup(path);
      if (!node) return fail(`cd: no such file or directory: ${args[0]}`);
      if (node.type !== "dir") return fail(`cd: not a directory: ${args[0]}`);
      return { cwd: path };
    },
  },
  pwd: {
    usage: "pwd",
    about: "Print the current directory",
    group: "files",
    run: ({ context }) => ({ lines: text(context.cwd) }),
  },
  cat: {
    usage: "cat FILE...",
    about: "Print files",
    group: "files",
    run: input => {
      const source = readInput("cat", input);
      if ("error" in source) return fail(source.error);
      return {
        lines: source.lines.map(line =>
          line.startsWith("# ") ? [tone("bold", line)] : [line]
        ),
      };
    },
  },
  tree: {
    usage: "tree [DIR]",
    about: "Draw a directory tree",
    group: "files",
    run: ({ args, context }) => {
      const node = lookup(resolvePath(context.cwd, args[0] ?? "."));
      if (node?.type !== "dir")
        return fail(`tree: ${args[0]}: not a directory`);
      const lines: Line[] = [[tone("dir", args[0] ?? ".")]];
      const walk = (parent: typeof node, indent: string) => {
        const entries = Array.from(parent.children).filter(
          ([name]) => !name.startsWith(".")
        );
        entries.forEach(([name, child], index) => {
          const last = index === entries.length - 1;
          lines.push([
            tone("dim", `${indent}${last ? "└── " : "├── "}`),
            nodeName(name, child),
          ]);
          // Project folders hold only a README, so they stay collapsed.
          if (child.type === "dir" && !child.repo) {
            walk(child, `${indent}${last ? "    " : "│   "}`);
          }
        });
      };
      walk(node, "");
      return { lines };
    },
  },
  find: {
    usage: "find TEXT",
    about: "Find files by name under the current directory",
    group: "files",
    run: ({ args, context }) => {
      const needle = (args.at(-1) ?? "").replace(/\*/g, "").toLowerCase();
      const lines: Line[] = [];
      const walk = (path: string) => {
        const node = lookup(path);
        if (node?.type !== "dir") return;
        node.children.forEach((_, name) => {
          const child = `${path === "/" ? "" : path}/${name}`;
          if (name.toLowerCase().includes(needle)) {
            lines.push([displayPath(child)]);
          }
          walk(child);
        });
      };
      walk(context.cwd);
      return { lines, ok: lines.length > 0 };
    },
  },
  grep: {
    usage: "grep [-iv] TEXT [FILE...]",
    about: "Keep lines containing text",
    group: "files",
    run: input => {
      const needle = input.args[0];
      if (!needle) return fail("usage: grep [-iv] TEXT [FILE...]");
      const source = readInput("grep", input, 1);
      if ("error" in source) return fail(source.error);
      const fold = (value: string) =>
        input.flags.has("i") ? value.toLowerCase() : value;
      const lines = source.lines.filter(
        line => fold(line).includes(fold(needle)) !== input.flags.has("v")
      );
      return { lines: lines.map(line => [line]), ok: lines.length > 0 };
    },
  },
  head: {
    usage: "head [-n COUNT] [FILE]",
    about: "First lines",
    group: "files",
    run: input => {
      const count = lineCount(input);
      return filterLines("head", lines => lines.slice(0, count))(input);
    },
  },
  tail: {
    usage: "tail [-n COUNT] [FILE]",
    about: "Last lines",
    group: "files",
    run: input => {
      const count = lineCount(input);
      return filterLines("tail", lines => (count ? lines.slice(-count) : []))(
        input
      );
    },
  },
  sort: {
    usage: "sort [-rn] [FILE]",
    about: "Sort lines",
    group: "files",
    run: input =>
      filterLines("sort", lines => {
        const sorted = [...lines].sort((a, b) =>
          input.flags.has("n")
            ? (parseFloat(a) || 0) - (parseFloat(b) || 0)
            : a.localeCompare(b)
        );
        return input.flags.has("r") ? sorted.reverse() : sorted;
      })(input),
  },
  wc: {
    usage: "wc [-lwc] [FILE]",
    about: "Count lines, words and characters",
    group: "files",
    run: input =>
      filterLines("wc", lines => {
        const body = lines.join("\n");
        const counts = {
          l: lines.length,
          w: body.split(/\s+/).filter(Boolean).length,
          c: body.length,
        };
        const wanted = Object.entries(counts).filter(([flag]) =>
          input.flags.has(flag)
        );
        return [
          (wanted.length ? wanted : Object.entries(counts))
            .map(([, count]) => count)
            .join(" "),
        ];
      })(input),
  },
  neofetch: {
    usage: "neofetch",
    about: "System summary",
    group: "system",
    run: ({ context }) => ({ lines: neofetch(context) }),
  },
  nmap: {
    usage: "nmap [localhost]",
    about: "List this desktop's apps as services (no network access)",
    group: "system",
    run: ({ args, context }) => {
      if (args[0] && args[0] !== "localhost" && args[0] !== "127.0.0.1") {
        return fail(
          "nmap: this shell has no network access; only localhost is available"
        );
      }
      return {
        lines: [
          [tone("dim", "Simulated scan of the apps on this desktop")],
          [tone("bold", "PORT      STATE  SERVICE")],
          ...context.apps.map(
            (app, index): Line => [
              `${`${8000 + index}/tcp`.padEnd(10)}`,
              tone("good", "open   "),
              app.command,
            ]
          ),
        ],
      };
    },
  },
  calc: {
    usage: "calc EXPRESSION",
    literal: true,
    about: "Arithmetic, for example calc 2^10 / 3",
    group: "system",
    run: ({ args }) => {
      try {
        return { lines: text(formatNumber(calculate(args.join(" ")))) };
      } catch (error) {
        return fail(`calc: ${(error as Error).message}`);
      }
    },
  },
  echo: {
    usage: "echo TEXT",
    literal: true,
    about: "Print text",
    group: "system",
    run: ({ args }) => ({ lines: text(args.join(" ")) }),
  },
  date: {
    usage: "date",
    about: "Your time and Bharani's",
    group: "system",
    run: ({ context }) => ({
      lines: [
        row("here", context.now.toString().replace(/ \(.*/, ""), 10),
        row(
          "Vellore",
          context.now.toLocaleString("en-GB", {
            timeZone: profile.timezone,
            dateStyle: "full",
            timeStyle: "medium",
          }),
          10
        ),
      ],
    }),
  },
  uptime: {
    usage: "uptime",
    about: "Session length",
    group: "system",
    run: ({ context }) => ({
      lines: text(`up ${uptimeText(context.uptime)}, 1 user`),
    }),
  },
  uname: {
    usage: "uname [-a]",
    about: "System name",
    group: "system",
    run: ({ flags }) => ({
      lines: text(
        flags.has("a") ? "DeveloperOS kali web/browser" : "DeveloperOS"
      ),
    }),
  },
  history: {
    usage: "history",
    about: "Commands from this session",
    group: "system",
    run: ({ context }) => ({
      lines: context.history.map((command, index) => [
        tone("dim", `${String(index + 1).padStart(4)}  `),
        command,
      ]),
    }),
  },
  sudo: {
    usage: "sudo COMMAND",
    about: "Run a command as root. Try sudo hire-me",
    group: "portfolio",
    run: ({ args }) => {
      if (args[0] !== "hire-me") {
        return fail("usage: sudo COMMAND");
      }
      return {
        lines: [
          [tone("good", "Access granted.")],
          [`Write to ${profile.email} or use the form that just opened.`],
        ],
        effects: [{ type: "openApp", app: "contact" }],
      };
    },
  },
  clear: {
    usage: "clear",
    about: "Clear the screen",
    group: "system",
    run: () => ({ effects: [{ type: "clear" }] }),
  },
  exit: {
    usage: "exit",
    about: "Leave the root shell, or close this terminal",
    group: "system",
    run: ({ context: { session } }) => {
      if (!session?.root) return { effects: [{ type: "exit" }] };
      session.root = false;
      session.env.USER = "bharani";
      return {};
    },
  },
};

// Every command also exists as a file, so that ls /usr/bin and which work.
const bin = filesystem.children.get("usr");
const binFiles = bin?.type === "dir" ? bin.children.get("bin") : undefined;
if (binFiles?.type === "dir") {
  for (const [name, command] of Object.entries(commands)) {
    binFiles.children.set(name, {
      type: "file",
      content: `# ${command.about}`,
    });
  }
}

const aliases: Record<string, string> = {
  ll: "ls -l",
  la: "ls -a",
  l: "ls",
  vim: "nano",
  vi: "nano",
  fastfetch: "neofetch",
  htop: "top",
  pico: "nano",
  bash: "sh",
  zsh: "sh",
  shutdown: "poweroff",
  "apt-get": "apt",
  more: "less",
  "xdg-open": "open",
  nslookup: "dig",
  host: "dig",
  "?": "help",
};

function findApp(context: ShellContext, name: string) {
  const wanted = name.toLowerCase();
  return context.apps.find(app =>
    [app.id, app.command, app.title.toLowerCase()].includes(wanted)
  );
}

export const newSession = (): Session => ({
  env: {
    USER: "bharani",
    HOME,
    SHELL: "/usr/bin/zsh",
    TERM: "xterm-256color",
    PATH: "/usr/bin",
    LANG: globalThis.navigator?.language ?? "en",
  },
  aliases: { ...aliases },
  lastOk: true,
  root: false,
});

/** Where output goes while a command line is still running. */
export type ShellOutput = {
  print?: (lines: Line[]) => void;
  effect?: (effect: Effect) => void;
  signal?: AbortSignal;
};
type Frame = {
  context: ShellContext;
  session: Session;
  out: Required<ShellOutput>;
  root: boolean;
  depth: number;
};

const MAX_DEPTH = 8;

/** Expands variables, $(commands) and file patterns in one word. */
async function expand(word: Word, frame: Frame, globbing: boolean) {
  let value = "";
  let pattern = "";
  let wild = false;
  for (const part of word) {
    let piece = "";
    if (part.kind === "text") piece = part.text;
    else if (part.kind === "variable") {
      piece =
        part.name === "?"
          ? frame.session.lastOk
            ? "0"
            : "1"
          : part.name === "PWD"
            ? frame.context.cwd
            : Object.hasOwn(frame.session.env, part.name)
              ? frame.session.env[part.name]
              : "";
    } else {
      const inner = await execute(part.source, {
        ...frame,
        depth: frame.depth + 1,
        out: { ...frame.out, print: () => {}, effect: () => {} },
      });
      piece = inner.stdout.map(plain).join(" ");
      frame.out.print(inner.lines.filter(line => !inner.stdout.includes(line)));
    }
    value += piece;
    const active = part.kind === "text" && !part.quoted;
    if (active && /[*?]/.test(piece)) wild = true;
    // Quoted wildcards must match themselves, so hide them from the pattern.
    pattern += active
      ? piece
      : piece.replace(/\*/g, "\u0001").replace(/\?/g, "\u0002");
  }
  if (!wild || !globbing) return [value];
  const slash = pattern.lastIndexOf("/") + 1;
  const folder = lookup(
    resolvePath(frame.context.cwd, pattern.slice(0, slash) || ".")
  );
  if (folder?.type !== "dir") return [value];
  const last = pattern.slice(slash);
  const expression = globToRegExp(last);
  const names = Array.from(folder.children.keys())
    .filter(
      name => expression.test(name) && (last[0] === "." || name[0] !== ".")
    )
    .sort();
  return names.length
    ? names.map(name => pattern.slice(0, slash) + name)
    : [value];
}

/** Letters to add, drop or swap to turn one word into another. */
function distance(from: string, to: string) {
  let row = Array.from({ length: to.length + 1 }, (_, index) => index);
  for (let i = 1; i <= from.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= to.length; j += 1) {
      next.push(
        Math.min(
          row[j] + 1,
          next[j - 1] + 1,
          row[j - 1] + (from[i - 1] === to[j - 1] ? 0 : 1)
        )
      );
    }
    row = next;
  }
  return row[to.length];
}

function notFound(name: string) {
  if (Object.hasOwn(packages, name)) {
    return fail(
      `Command '${name}' not found, but can be installed with:\nsudo apt install ${name}`
    );
  }
  const reach = name.length > 4 ? 2 : 1;
  const letters = (word: string) => Array.from(word).sort().join("");
  const near = Object.keys(commands).filter(
    known =>
      name.length > 1 &&
      (distance(name, known) <= reach || letters(name) === letters(known))
  );
  return fail(
    near.length
      ? `Command '${name}' not found, did you mean:\n${near
          .slice(0, 4)
          .map(known => `  command '${known}'`)
          .join("\n")}`
      : `${name}: command not found`
  );
}

/** Whether the first word of a line would run something. */
export const isCommand = (name: string, context: ShellContext) =>
  Object.hasOwn(commands, name) ||
  Object.hasOwn(context.session?.aliases ?? aliases, name) ||
  Boolean(packageCommand(name) ?? findApp(context, name)) ||
  (name.includes("/") &&
    lookup(resolvePath(context.cwd, name))?.type === "file");

async function runCommand(
  words: string[],
  frame: Frame,
  stdin: string[] | null,
  piped: boolean,
  emit: (line: Line) => void
): Promise<Output> {
  const [name, ...raw] = words;
  const { context } = frame;
  if (name === "sudo" && /^(su|-i|-s)$/.test(raw[0] ?? "")) {
    frame.session.root = true;
    frame.session.env.USER = "root";
    return {};
  }
  if (name === "sudo" && raw.length && raw[0] !== "hire-me") {
    const alias = Object.hasOwn(frame.session.aliases, raw[0])
      ? frame.session.aliases[raw[0]].split(" ")
      : [raw[0]];
    return runCommand(
      [...alias, ...raw.slice(1)],
      { ...frame, root: true },
      stdin,
      piped,
      emit
    );
  }
  if ((name === "sh" && raw.length) || name.includes("/")) {
    const path = name === "sh" ? raw[0] : name;
    const node = lookup(resolvePath(context.cwd, path));
    if (node?.type !== "file") {
      return fail(
        `zsh: ${node ? "is a directory" : "no such file or directory"}: ${path}`
      );
    }
    let ok = true;
    for (const line of linesOf(node.content)) {
      if (frame.out.signal.aborted) return { ok: false };
      const step = await execute(line, {
        ...frame,
        depth: frame.depth + 1,
        out: { ...frame.out, print: lines => lines.forEach(emit) },
      });
      ok = step.ok;
      context.cwd = step.cwd;
    }
    return { ok, cwd: context.cwd };
  }
  const command = Object.hasOwn(commands, name)
    ? commands[name]
    : packageCommand(name);
  if (!command) {
    const app = findApp(context, name);
    if (!app) return notFound(name);
    const target =
      raw[0] && ["files", "editor"].includes(app.id)
        ? resolvePath(context.cwd, raw[0])
        : raw[0];
    return { effects: [{ type: "openApp", app: app.id, target }] };
  }
  if (raw[0] === "--help") {
    return { lines: [[tone("bold", command.usage)], [command.about]] };
  }
  const isFlag = (word: string) => !command.literal && /^-[a-z]+$/i.test(word);
  return command.run({
    args: raw.filter(word => !isFlag(word)),
    flags: new Set(raw.filter(isFlag).flatMap(word => word.slice(1).split(""))),
    raw,
    stdin,
    piped,
    root: frame.root,
    context,
    emit,
    signal: frame.out.signal,
  });
}

async function execute(line: string, frame: Frame): Promise<ShellResult> {
  const { session, out } = frame;
  const context = { ...frame.context, session };
  const result: ShellResult = {
    lines: [],
    stdout: [],
    cwd: context.cwd,
    effects: [],
    ok: session.lastOk,
  };
  const show = (lines: Line[], isError = false) => {
    if (!lines.length) return;
    if (!isError) result.stdout.push(...lines);
    result.lines.push(...lines);
    out.print(lines);
  };
  const stop = (message: string) => {
    show([[tone("bad", `zsh: ${message}`)]], true);
    session.lastOk = false;
    result.ok = false;
    return result;
  };
  if (frame.depth > MAX_DEPTH) return stop("maximum nesting depth reached");

  let pipelines;
  try {
    pipelines = parseLine(line);
  } catch (error) {
    return stop((error as Error).message);
  }

  for (const { when, stages } of pipelines) {
    if (when === "ok" && !session.lastOk) continue;
    if (when === "failed" && session.lastOk) continue;
    let stdin: string[] | null = null;
    for (const [index, stage] of stages.entries()) {
      if (out.signal.aborted) return { ...result, ok: false };
      const here: Frame = { ...frame, context };
      let words: string[] = [];
      for (const word of stage.words) {
        const literal = words[0] === "calc";
        words.push(...(await expand(word, here, !literal)));
      }

      const last = index === stages.length - 1;
      let file: { path: string; append: boolean } | null = null;
      let hideErrors = false;
      for (const { to, target } of stage.redirects) {
        const [name] = await expand(target, here, false);
        const path = resolvePath(context.cwd, name);
        if (to === "2>") hideErrors = true;
        else if (to === "<") {
          const node = lookup(path);
          if (node?.type !== "file") {
            return stop(`no such file or directory: ${name}`);
          }
          stdin = linesOf(node.content);
        } else file = { path, append: to === ">>" };
      }

      // NAME=value on its own sets a variable.
      while (words.length) {
        const found = /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(words[0]);
        if (!found) break;
        session.env[found[1]] = found[2];
        words = words.slice(1);
      }

      const collected: Line[] = [];
      const direct = last && !file;
      const emit = (item: Line) => {
        if (direct) show([item]);
        else collected.push(item);
      };
      let output: Output = { ok: true };
      if (words.length) {
        const first = words[0];
        if (Object.hasOwn(session.aliases, first)) {
          const [alias] = parseLine(session.aliases[first]);
          const expanded: string[] = [];
          for (const word of alias?.stages[0].words ?? []) {
            expanded.push(...(await expand(word, here, true)));
          }
          words = [...expanded, ...words.slice(1)];
        }
        try {
          output = await runCommand(words, here, stdin, !direct, emit);
        } catch (error) {
          if (!(error instanceof VfsError)) throw error;
          output = fail(`${words[0]}: ${error.message}`);
        }
      }
      if (output.error) {
        if (!hideErrors) show(output.lines ?? [], true);
      } else (output.lines ?? []).forEach(emit);
      for (const effect of output.effects ?? []) {
        result.effects.push(effect);
        out.effect(effect);
      }
      if (output.cwd && output.cwd !== context.cwd) {
        session.env.OLDPWD = context.cwd;
        context.cwd = output.cwd;
      }
      session.lastOk = output.ok ?? true;

      if (file) {
        const node = lookup(file.path);
        const before = file.append && node?.type === "file" ? node.content : "";
        const body = collected.map(item => `${plain(item)}\n`).join("");
        try {
          writeFile(file.path, before + body, frame.root);
        } catch (error) {
          if (!(error instanceof VfsError)) throw error;
          return stop(
            `${error.message.toLowerCase()}: ${displayPath(file.path)}`
          );
        }
      }
      stdin = file ? [] : collected.map(plain);
    }
  }
  result.cwd = context.cwd;
  result.ok = session.lastOk;
  return result;
}

export function runShell(
  line: string,
  context: ShellContext,
  out: ShellOutput = {}
): Promise<ShellResult> {
  return execute(line, {
    context,
    session: context.session ?? newSession(),
    out: {
      print: out.print ?? (() => {}),
      effect: out.effect ?? (() => {}),
      signal: out.signal ?? new AbortController().signal,
    },
    root: context.session?.root ?? false,
    depth: 0,
  });
}

/** Completes the last word. Returns the new input and any ambiguous options. */
export function complete(line: string, context: ShellContext) {
  const start = /[^\s|;&>]*$/.exec(line)?.index ?? 0;
  const word = line.slice(start);
  const before =
    line
      .slice(0, start)
      .split(/[|;]|&&/)
      .at(-1)
      ?.trim()
      .replace(/^sudo\b\s*/, "") ?? "";
  let prefix = "";
  let options: string[];
  if (!before) {
    options = [
      ...Object.keys(commands),
      ...Object.keys(aliases),
      ...context.apps.map(app => app.command),
    ];
  } else if (/^(open|xdg-open|explore)$/.test(before)) {
    options = [
      ...repos.map(repo => repo.name),
      ...context.apps.map(app => app.command),
    ];
  } else if (before === "theme" || before === "wallpaper") {
    options = Object.keys(schema[before].options);
  } else if (before === "preset") options = Object.keys(presets);
  else if (before === "config") options = ["list", "get", "set", "reset"];
  else if (/^config (get|set)$/.test(before)) options = configKeys;
  else if (/^config set \w+$/.test(before)) {
    const key = configKeys.find(name => name === before.split(" ")[2]);
    options = key ? allowedValues(key).split(" | ") : [];
  } else if (before === "help" || before === "man") {
    options = Object.keys(commands);
  } else {
    prefix = word.slice(0, word.lastIndexOf("/") + 1);
    const node = lookup(resolvePath(context.cwd, prefix || "."));
    options =
      node?.type === "dir"
        ? Array.from(node.children, ([name, child]) =>
            child.type === "dir" ? `${name}/` : name
          )
        : [];
  }
  const typed = word.slice(prefix.length);
  const matches = Array.from(new Set(options))
    .filter(
      option =>
        option.toLowerCase().startsWith(typed.toLowerCase()) &&
        (typed.startsWith(".") || !option.startsWith("."))
    )
    .sort();
  if (!matches.length) return { line, options: [] };
  let common = matches[0];
  for (const match of matches) {
    while (!match.toLowerCase().startsWith(common.toLowerCase())) {
      common = common.slice(0, -1);
    }
  }
  const finished = matches.length === 1 && !common.endsWith("/") ? " " : "";
  return {
    line: `${line.slice(0, start)}${prefix}${common || typed}${finished}`,
    options: matches.length > 1 ? matches : [],
  };
}

export const promptPath = (cwd: string) =>
  cwd === HOME ? "~" : displayPath(cwd);
