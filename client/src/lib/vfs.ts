// The desktop's filesystem. It starts as a home directory built from the
// portfolio record. Visitors can change it, and their changes are kept in their
// own browser as a list that is replayed over the original on the next visit.
import { useSyncExternalStore } from "react";
import {
  achievements,
  identity,
  missions,
  profile,
  repos,
  repoUrl,
  skills,
  socials,
  statusLabel,
  syncedAt,
  type PortfolioRepo,
} from "@/data/portfolio";

import { bootLog } from "./bootLog";

export type FileNode = { type: "file"; content: string; mtime?: string };
export type DirNode = {
  type: "dir";
  children: Map<string, VfsNode>;
  mtime?: string;
  /** Set on project directories so the file manager can show its details. */
  repo?: PortfolioRepo;
};
export type VfsNode = FileNode | DirNode;

export const HOME = "/home/bharani";

const file = (content: string): FileNode => ({ type: "file", content });
/** A file whose content is worked out each time it is read, as in /proc. */
const live = (read: () => string): FileNode => ({
  type: "file",
  get content() {
    return read();
  },
});
const dir = (
  entries: Record<string, VfsNode>,
  repo?: PortfolioRepo
): DirNode => ({
  type: "dir",
  children: new Map(Object.entries(entries)),
  repo,
  mtime: repo?.pushedAt,
});
const bullets = (items: readonly string[]) =>
  items.map(item => `- ${item}`).join("\n");
const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const { currently, research, quests, loadout } = identity;

const home = dir({
  ".local": dir({
    share: dir({ Trash: dir({ files: dir({}), info: dir({}) }) }),
  }),
  Desktop: dir({}),
  Documents: dir({}),
  Downloads: dir({}),
  Music: dir({}),
  Pictures: dir({}),
  Public: dir({}),
  Templates: dir({}),
  Videos: dir({}),
  "about.md": file(
    `# ${profile.name}

${profile.role}
${profile.bio}

"${identity.philosophy}"

Location    ${profile.location}
Education   ${profile.education}
GitHub      ${profile.github}
Portfolio   ${profile.portfolio}
Hireable    ${profile.hireable ? "yes" : "not right now"}`
  ),
  "contact.txt": file(
    `Email       ${profile.email}\n${socials.map(([name, , url]) => `${name.padEnd(17)}${url}`).join("\n")}`
  ),
  "now.md": file(
    `# Now

Building        ${currently.building}
Experimenting   ${currently.experimenting}
Learning        ${currently.learning}
Researching     ${currently.researching}
Next            ${currently.next}`
  ),
  "timeline.md": file(
    identity.lore.map(item => `${item.year.padEnd(10)}${item.text}`).join("\n")
  ),
  projects: dir(
    Object.fromEntries(
      repos.map(repo => [
        repo.name,
        dir(
          {
            "README.md": file(
              `# ${repo.name}

${repo.description}

Language    ${repo.language}
Category    ${repo.category}
Status      ${statusLabel[repo.status]}
Stars       ${repo.stars}
Last push   ${repo.pushedAt}
Source      ${repoUrl(repo.name)}${repo.homepage ? `\nDemo        ${repo.homepage}` : ""}`
            ),
          },
          repo
        ),
      ])
    )
  ),
  missions: dir(
    Object.fromEntries(
      missions.map(mission => [
        `${mission.id}-${slug(mission.name)}.md`,
        file(
          `# Mission ${mission.id}: ${mission.name}

${mission.objective}

Type        ${mission.type}
Stack       ${mission.stack}
Status      ${mission.status}
Progress    ${mission.progress}% (manual estimate)
Source      ${repoUrl(mission.repo)}`
        ),
      ])
    )
  ),
  research: dir({
    "question.md": file(research.current_question),
    "topics.md": file(
      `# Investigating\n${bullets(research.investigating)}\n\n# Experimenting\n${bullets(research.experimenting)}\n\n# Understanding\n${bullets(research.understanding)}`
    ),
    "experiment.md": file(
      `${identity.experiment.title}\n\nVehicle   ${identity.experiment.vehicle}\nStatus    ${identity.experiment.status}`
    ),
  }),
  skills: dir({
    ...Object.fromEntries(
      Object.entries(skills).map(([group, items]) => [
        `${slug(group)}.txt`,
        file(items.join("\n")),
      ])
    ),
    "loadout.md": file(
      `# Equipped\n${bullets(loadout.equipped)}\n\n# Learning\n${bullets(loadout.learning)}\n\n# Experimental\n${bullets(loadout.experimental)}`
    ),
  }),
  achievements: dir(
    Object.fromEntries(
      achievements.map(([event, project, result, about]) => [
        `${slug(event)}.txt`,
        file(
          `${event}\n\nProject   ${project}\nResult    ${result}\n\n${about}`
        ),
      ])
    )
  ),
  "quests.md": file(
    `# Main quest\n${quests.main.title} (${quests.main.status.toLowerCase()})\n\n# Side quests\n${quests.side.map(quest => `[${quest.done ? "x" : " "}] ${quest.title}`).join("\n")}`
  ),
  ".zshrc": file(
    `# Preferences live in Settings, or use the config command:
#   config list
#   config set theme dracula
#   preset phosphor
alias ll='ls -l'
alias la='ls -a'`
  ),
  "hello.sh": file(
    `#!/bin/zsh
# Run me with: sh hello.sh
echo "Hello from $USER on $(hostname)"
echo "There are $(ls projects | wc -l) projects here."
cat now.md | head -n 4`
  ),
});

const startedAt = Date.now();
const cores = () => globalThis.navigator?.hardwareConcurrency || 1;

export const root = dir({
  boot: dir({}),
  dev: dir({ null: file("") }),
  etc: dir({
    "os-release": file(
      `PRETTY_NAME="Developer OS (Kali-style web desktop)"
NAME="Developer OS"
ID=developer-os
HOME_URL="${repoUrl("Developer-OS")}"
SNAPSHOT="${syncedAt}"`
    ),
    hostname: file("kali"),
    hosts: file("127.0.0.1\tlocalhost\n127.0.1.1\tkali"),
    passwd: file(
      `root:x:0:0:root:/root:/usr/bin/zsh\nbharani:x:1000:1000:${profile.name}:${HOME}:/usr/bin/zsh`
    ),
    shells: file("/usr/bin/zsh"),
    motd: file(
      "This desktop is a portfolio. Your files stay in this browser. Run reset-home to restore the originals."
    ),
  }),
  home: dir({ bharani: home }),
  media: dir({}),
  mnt: dir({}),
  opt: dir({}),
  proc: dir({
    cpuinfo: live(() =>
      Array.from(
        { length: cores() },
        (_, index) => `processor\t: ${index}\nmodel name\t: Browser thread`
      ).join("\n\n")
    ),
    uptime: live(() => ((Date.now() - startedAt) / 1000).toFixed(2)),
    version: live(
      () => `Developer OS on ${globalThis.navigator?.userAgent ?? "unknown"}`
    ),
  }),
  root: dir({}),
  srv: dir({}),
  tmp: dir({}),
  usr: dir({ bin: dir({}) }),
  var: dir({ log: dir({ "boot.log": file(bootLog.join("\n")) }) }),
});

/** Resolves ~, ., .. and relative segments into an absolute path. */
export function resolvePath(cwd: string, input: string) {
  const expanded = input.replace(/^~(?=\/|$)/, HOME);
  const parts = expanded.startsWith("/") ? [] : cwd.split("/").filter(Boolean);
  for (const part of expanded.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return `/${parts.join("/")}`;
}

export function lookup(path: string): VfsNode | null {
  let node: VfsNode = root;
  for (const part of path.split("/").filter(Boolean)) {
    if (node.type !== "dir") return null;
    const next: VfsNode | undefined = node.children.get(part);
    if (!next) return null;
    node = next;
  }
  return node;
}

export const displayPath = (path: string) =>
  path === HOME || path.startsWith(`${HOME}/`)
    ? `~${path.slice(HOME.length)}`
    : path;

export const projectPath = (name: string) => `${HOME}/projects/${name}`;

// ---- Changes ----

type Change =
  | { path: string; kind: "file"; content: string; mtime: string }
  | { path: string; kind: "dir" | "gone"; mtime: string };

const STORAGE_KEY = "developer-os-files-v1";
const MAX_STORED = 1_000_000;
const listeners = new Set<() => void>();
let changes: Change[] = [];
let revision = 0;

/** Failures carry the reason a real system would give. */
export class VfsError extends Error {}

export const parentOf = (path: string) => path.replace(/\/[^/]*$/, "") || "/";
export const nameOf = (path: string) => path.slice(path.lastIndexOf("/") + 1);
export const joinPath = (folder: string, name: string) =>
  `${folder === "/" ? "" : folder}/${name}`;
const within = (path: string, folder: string) =>
  path === folder || path.startsWith(`${folder}/`);

/** Changes anyone may make. Root can also write outside these folders. */
export const canWrite = (path: string, asRoot = false) =>
  asRoot || path.startsWith(`${HOME}/`) || path.startsWith("/tmp/");

function apply(change: Change) {
  const parent = lookup(parentOf(change.path));
  if (parent?.type !== "dir") return;
  const name = nameOf(change.path);
  const { mtime } = change;
  if (change.kind === "gone") parent.children.delete(name);
  else if (change.kind === "file") {
    parent.children.set(name, { type: "file", content: change.content, mtime });
  } else {
    parent.children.set(name, { type: "dir", children: new Map(), mtime });
  }
}

const original = new Set<string>();
(function remember(node: DirNode, path: string) {
  node.children.forEach((child, name) => {
    const at = joinPath(path, name);
    original.add(at);
    if (child.type === "dir") remember(child, at);
  });
})(root, "/");

try {
  const saved: unknown = JSON.parse(
    globalThis.localStorage?.getItem(STORAGE_KEY) ?? "[]"
  );
  if (Array.isArray(saved)) {
    changes = saved.filter(
      (item): item is Change =>
        typeof item?.path === "string" &&
        item.path.startsWith("/") &&
        typeof item.mtime === "string" &&
        (item.kind === "dir" ||
          item.kind === "gone" ||
          (item.kind === "file" && typeof item.content === "string"))
    );
    changes.forEach(apply);
  }
} catch {
  // Blocked or damaged storage: start from the original files.
}

function record(kept: Change[], added: Change[]) {
  const next = [...kept, ...added];
  const text = JSON.stringify(next);
  if (text.length > MAX_STORED) throw new VfsError("No space left on device");
  added.forEach(apply);
  changes = next;
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, text);
  } catch {
    // The change still applies for this visit.
  }
  revision += 1;
  listeners.forEach(listener => listener());
}

function requireParent(path: string, asRoot: boolean) {
  const parent = lookup(parentOf(path));
  if (!parent) throw new VfsError("No such file or directory");
  if (parent.type !== "dir") throw new VfsError("Not a directory");
  if (path === "/" || !canWrite(path, asRoot))
    throw new VfsError("Permission denied");
}

export function writeFile(path: string, content: string, asRoot = false) {
  if (path === "/dev/null") return;
  if (lookup(path)?.type === "dir") throw new VfsError("Is a directory");
  requireParent(path, asRoot);
  record(
    changes.filter(item => item.path !== path || item.kind !== "file"),
    [{ path, kind: "file", content, mtime: new Date().toISOString() }]
  );
}

export function makeDir(path: string, asRoot = false) {
  if (lookup(path)) throw new VfsError("File exists");
  requireParent(path, asRoot);
  record(changes, [{ path, kind: "dir", mtime: new Date().toISOString() }]);
}

export function removePath(path: string, asRoot = false) {
  if (!lookup(path)) throw new VfsError("No such file or directory");
  if (within(HOME, path)) throw new VfsError("Device or resource busy");
  requireParent(path, asRoot);
  const gone: Change = { path, kind: "gone", mtime: new Date().toISOString() };
  record(
    changes.filter(item => !within(item.path, path)),
    original.has(path) ? [gone] : []
  );
  apply(gone);
}

export function copyPath(from: string, to: string, asRoot = false) {
  const source = lookup(from);
  if (!source) throw new VfsError("No such file or directory");
  if (from === to) throw new VfsError("Source and destination are the same");
  if (source.type === "file") return writeFile(to, source.content, asRoot);
  if (within(to, from))
    throw new VfsError("Cannot copy a directory into itself");
  if (lookup(to)?.type === "file") throw new VfsError("Not a directory");
  if (!lookup(to)) makeDir(to, asRoot);
  Array.from(source.children.keys()).forEach(name =>
    copyPath(joinPath(from, name), joinPath(to, name), asRoot)
  );
}

export function movePath(from: string, to: string, asRoot = false) {
  if (!canWrite(from, asRoot)) throw new VfsError("Permission denied");
  if (within(HOME, from)) throw new VfsError("Device or resource busy");
  copyPath(from, to, asRoot);
  removePath(from, asRoot);
}

/** Forgets every change. The original tree returns when the page reloads. */
export function resetFiles() {
  try {
    globalThis.localStorage?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
}

/** Re-renders the caller whenever a file changes. */
export const useFiles = () =>
  useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => revision
  );
