// The terminal's command interpreter. It is a pure function of its input: it
// returns text plus a list of effects, and never evaluates visitor input.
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
  type GitHubTotals,
} from "@/data/portfolio";
import { calculate, formatNumber } from "./calculate";
import {
  allowedValues,
  parseText,
  presets,
  schema,
  type Config,
  type ConfigKey,
} from "./config";
import {
  displayPath,
  HOME,
  lookup,
  projectPath,
  resolvePath,
  type VfsNode,
} from "./vfs";

export type Tone = "accent" | "good" | "warn" | "bad" | "dim" | "dir" | "bold";
export type Segment = string | { tone: Tone; text: string };
export type Line = Segment[];

export type Effect =
  | { type: "clear" }
  | { type: "exit" }
  | { type: "openApp"; app: string; target?: string }
  | { type: "openUrl"; url: string }
  | { type: "config"; changes: Partial<Config> }
  | { type: "preset"; id: string }
  | { type: "resetConfig" };

export type ShellContext = {
  cwd: string;
  history: string[];
  config: Config;
  totals: GitHubTotals;
  totalsSource: "live" | "snapshot";
  /** App ids and titles that can be launched by name. */
  apps: { id: string; title: string; command: string }[];
  now: Date;
  /** Milliseconds since the desktop session started. */
  uptime: number;
};

export type ShellResult = {
  lines: Line[];
  cwd: string;
  effects: Effect[];
  ok: boolean;
};

type Input = {
  args: string[];
  flags: Set<string>;
  stdin: string[] | null;
  piped: boolean;
  context: ShellContext;
};
type Output = {
  lines?: Line[];
  effects?: Effect[];
  cwd?: string;
  ok?: boolean;
};
type Command = {
  usage: string;
  about: string;
  group: "files" | "portfolio" | "desktop" | "system";
  run: (input: Input) => Output;
};

const tone = (name: Tone, text: string): Segment => ({ tone: name, text });
export const plain = (line: Line) =>
  line
    .map(segment => (typeof segment === "string" ? segment : segment.text))
    .join("");
const text = (value: string): Line[] => value.split("\n").map(line => [line]);
const fail = (message: string): Output => ({
  lines: [[tone("bad", message)]],
  ok: false,
});
const row = (label: string, value: string, width = 14): Line => [
  tone("accent", label.padEnd(width)),
  value,
];

function readInput(
  name: string,
  { args, stdin, context }: Input,
  from = 0
): { lines: string[] } | { error: string } {
  const files = args.slice(from);
  if (!files.length) {
    return stdin ? { lines: stdin } : { error: `${name}: missing file` };
  }
  const lines: string[] = [];
  for (const path of files) {
    const node = lookup(resolvePath(context.cwd, path));
    if (!node) return { error: `${name}: ${path}: No such file or directory` };
    if (node.type === "dir") {
      return { error: `${name}: ${path}: Is a directory` };
    }
    lines.push(...node.content.split("\n"));
  }
  return { lines };
}

function lineCount({ args }: Input) {
  const at = args.findIndex(arg => /^\d+$/.test(arg));
  return at < 0 ? 10 : Number(args.splice(at, 1)[0]);
}

const nodeSize = (node: VfsNode) =>
  node.type === "file" ? node.content.length : 4096;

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
    field("Shell", "zsh (read-only)"),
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

function configCommand({ args, context }: Input): Output {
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
    return configCommand({ args: ["set", key, args[0]], context } as Input);
  };

const filterLines =
  (name: string, change: (lines: string[]) => string[]) =>
  (input: Input): Output => {
    const source = readInput(name, input);
    return "error" in source
      ? fail(source.error)
      : { lines: change(source.lines).map(line => [line]) };
  };

export const commands: Record<string, Command> = {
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
              "Pipes work: projects | grep Rust. Tab completes, arrows recall history, Ctrl+L clears."
            ),
          ],
        ],
      };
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
    run: ({ piped }) =>
      piped
        ? { lines: text("bharani") }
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
    run: ({ context }) =>
      commands.cat.run({
        args: ["~/about.md"],
        flags: new Set(),
        stdin: null,
        piped: false,
        context,
      }),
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
      if (node?.type === "dir") {
        return { effects: [{ type: "openApp", app: "files", target: path }] };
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
              `${item.type === "dir" ? "dr-xr-xr-x" : "-r--r--r--"} bharani ${String(nodeSize(item)).padStart(6)}  `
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
    about: "Change directory",
    group: "files",
    run: ({ args, context }) => {
      const path = resolvePath(context.cwd, args[0] ?? "~");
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
    usage: "sort [FILE]",
    about: "Sort lines",
    group: "files",
    run: filterLines("sort", lines =>
      [...lines].sort((a, b) => a.localeCompare(b))
    ),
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
    usage: "sudo hire-me",
    about: "The one privileged command",
    group: "portfolio",
    run: ({ args }) => {
      if (args[0] !== "hire-me") {
        return fail(
          `bharani is not allowed to run '${args.join(" ")}' here. Try sudo hire-me.`
        );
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
    about: "Close this terminal",
    group: "system",
    run: () => ({ effects: [{ type: "exit" }] }),
  },
};

const aliases: Record<string, string> = {
  ll: "ls -l",
  la: "ls -a",
  fastfetch: "neofetch",
  "xdg-open": "open",
  "?": "help",
};

function findApp(context: ShellContext, name: string) {
  const wanted = name.toLowerCase();
  return context.apps.find(app =>
    [app.id, app.command, app.title.toLowerCase()].includes(wanted)
  );
}

/** Splits on spaces and pipes, honouring single and double quotes. */
export function tokenize(line: string): string[][] {
  const stages: string[][] = [[]];
  let word = "";
  let started = false;
  let quote = "";
  const push = () => {
    if (started) stages[stages.length - 1].push(word);
    word = "";
    started = false;
  };
  for (const char of line) {
    if (quote) {
      if (char === quote) quote = "";
      else word += char;
    } else if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (char === "|") {
      push();
      stages.push([]);
    } else if (/\s/.test(char)) push();
    else {
      word += char;
      started = true;
    }
  }
  if (quote) throw new Error("unmatched quote");
  push();
  return stages;
}

export function runShell(line: string, context: ShellContext): ShellResult {
  const result: ShellResult = {
    lines: [],
    cwd: context.cwd,
    effects: [],
    ok: true,
  };
  let stages: string[][];
  try {
    stages = tokenize(line);
  } catch (error) {
    return {
      ...result,
      ok: false,
      lines: [[tone("bad", `zsh: ${(error as Error).message}`)]],
    };
  }
  if (stages.length === 1 && !stages[0].length) return result;

  let stdin: string[] | null = null;
  for (const [index, stage] of stages.entries()) {
    if (!stage.length) {
      return {
        ...result,
        ok: false,
        lines: [[tone("bad", "zsh: parse error near `|'")]],
      };
    }
    const [first, ...rest] = stage;
    const words = Object.hasOwn(aliases, first)
      ? [...aliases[first].split(" "), ...rest]
      : stage;
    const name = words[0];
    const command = Object.hasOwn(commands, name) ? commands[name] : undefined;
    let output: Output;
    if (command) {
      const raw = words.slice(1);
      // Text commands take their arguments literally.
      const literal = ["echo", "calc", "config"].includes(name);
      const isFlag = (word: string) => !literal && /^-[a-z]+$/i.test(word);
      output = command.run({
        args: raw.filter(word => !isFlag(word)),
        flags: new Set(
          raw.filter(isFlag).flatMap(word => word.slice(1).split(""))
        ),
        stdin,
        piped: index < stages.length - 1,
        context: { ...context, cwd: result.cwd },
      });
    } else {
      const app = findApp(context, name);
      output = app
        ? {
            effects: [
              { type: "openApp", app: app.id, target: words[1] || undefined },
            ],
          }
        : fail(`zsh: command not found: ${name}. Try help.`);
    }
    result.effects.push(...(output.effects ?? []));
    result.cwd = output.cwd ?? result.cwd;
    result.ok = output.ok ?? true;
    result.lines = output.lines ?? [];
    if (!command && !result.ok) return result;
    stdin = result.lines.map(plain);
  }
  return result;
}

/** Completes the last word. Returns the new input and any ambiguous options. */
export function complete(line: string, context: ShellContext) {
  const start = Math.max(line.lastIndexOf(" "), line.lastIndexOf("|")) + 1;
  const word = line.slice(start);
  const before = line.slice(0, start).split("|").at(-1)?.trim() ?? "";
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
