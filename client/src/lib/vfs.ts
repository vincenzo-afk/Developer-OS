// A read-only home directory built from the portfolio record. The terminal and
// the file manager both browse this tree.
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

export type FileNode = { type: "file"; content: string };
export type DirNode = {
  type: "dir";
  children: Map<string, VfsNode>;
  /** Set on project directories so the file manager can show its details. */
  repo?: PortfolioRepo;
};
export type VfsNode = FileNode | DirNode;

export const HOME = "/home/bharani";

const file = (content: string): FileNode => ({ type: "file", content });
const dir = (
  entries: Record<string, VfsNode>,
  repo?: PortfolioRepo
): DirNode => ({
  type: "dir",
  children: new Map(Object.entries(entries)),
  repo,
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
});

export const root = dir({
  home: dir({ bharani: home }),
  etc: dir({
    "os-release": file(
      `PRETTY_NAME="Developer OS (Kali-style web desktop)"
NAME="Developer OS"
HOME_URL="${repoUrl("Developer-OS")}"
SNAPSHOT="${syncedAt}"`
    ),
    hostname: file("kali"),
    motd: file(
      "This desktop is a portfolio. Files are read-only and no command leaves your browser."
    ),
  }),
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
