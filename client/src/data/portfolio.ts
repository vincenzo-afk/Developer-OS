// The public record. GitHub-derived values come from the generated snapshot;
// only what GitHub cannot know (categories, socials, education) is written here.
// The server imports this file at runtime, so keep relative ".js" specifiers.
import { snapshot } from "./snapshot.generated.js";

export type RepoStatus = "live" | "building" | "source" | "fork";

export type PortfolioRepo = {
  name: string;
  description: string;
  language: string;
  stars: number;
  status: RepoStatus;
  category: string;
  homepage?: string;
  topics?: string[];
  pushedAt?: string;
};

export const syncedAt = snapshot.syncedAt;
export const identity = snapshot.identity;
export const missions = snapshot.missions;
export const milestones = snapshot.milestones;

export const profile = {
  name: "Bharani Kumar S",
  handle: "vincenzo-afk",
  role: "Full Stack Developer & AI Systems Builder",
  location: "Vellore, Tamil Nadu, India",
  timezone: "Asia/Kolkata",
  education: "B.E. Computer Science, 2nd year, Kingston Engineering College",
  email: "itsmebk2007@gmail.com",
  bio: "Building intelligent web apps, automation tools, and multi-model AI systems, focused on real-world impact.",
  portfolio: "https://vincenzo-afk.vercel.app/",
  github: "https://github.com/vincenzo-afk",
  avatar: "https://avatars.githubusercontent.com/u/233260680?v=4",
  hireable: snapshot.user.hireable,
  joined: snapshot.user.createdAt,
};

const categoryMembers: Record<string, string> = {
  "AI Systems":
    "AgentWeb AI-IDE ariadne-web-agent BASIC-JARVIS browserbrain CrewPilot DEVNEXUS enterprise-rag-rocm hackerrank-agent hackerrank-orchestrate-december26 hackerrank-orchestrate-ghost-data Intelis-Agent IRIS Jolt Kernel-One Lucie-AI MAYA Mika NOVA NOVA_FRAMEWORK NOVA-exe OpenAgentNet PrivatePulse-AI roastmycode SlideForge SocialGuard-RL Sovereign TruthNet vanta vanta-code verbix Vernacular xithsense Zen-2",
  Security: "CypherID FAKE_IDENTITY ReconGPT VantaDNS",
  Systems: "beamdesk-portal DropLink MeshOS NEXUS-ENGINE Pod see",
  "Computer Vision":
    "crowd-detection Glyph SHADOWGHOST VisionX WIFI-based-human-presence-detection-system",
  Product:
    "Atmosphere ATTENDENCE-HUB AutoVault Bio-builder CalendraX CHAT cinebench CLOTHOPIA ethos-wear foodiexz GHOSTHUB habit-tracker HirePattern INDIA.GOV KingstonConnect Ledgerly Medibook MEETING-MANAGER Paylo PenFlow Proctored-MCQ-Exam-Platform Recipe Shutterly SnapLink SPORTS StreamMax Synapse tn-land-tracker todo-app TRIPPLANNER",
  Games:
    "AEROFLAP brawl-royale Chessvibe MARIO MOMS-AT-TEMPLE NIGHTFALL sudokuflow XOTrix",
  Audio: "chaos-vpn clubhouse-dj Infera",
  "Dev & Design":
    "ascii-terminal CraftUI Developer-OS Mythology-Atlas Pagecraft PORTFOLIO vanta-v5- vincenzo-afk",
};
const categoryOf = new Map(
  Object.entries(categoryMembers).flatMap(([category, names]) =>
    names.split(" ").map(name => [name, category] as const)
  )
);

// Repositories whose GitHub description is empty, summarised from their READMEs.
const describedByReadme: Record<string, string> = {
  AutoVault: "Automation and vault management system.",
  foodiexz: "Full-stack food ordering, from discovery to delivery.",
  "INDIA.GOV":
    "Dependency-free prototype for finding Indian government services and schemes.",
  Mika: "Offline, voice-controlled Android assistant with a Rust core and on-device models.",
  "MOMS-AT-TEMPLE":
    "Temple of Monks: a browser-playable 3D game built from a full design specification.",
  see: "Cross-platform CLI that lets AI agents look at and operate any desktop UI.",
  Shutterly:
    "Practice-led photography learning: change one setting, inspect the result.",
  "vanta-v5-": "Fifth iteration of the VANTA dark interface.",
  Vernacular:
    "Real-time voice translation that preserves register: sarcasm, urgency, warmth.",
};

const building = new Set(
  missions.filter(item => item.status === "BUILDING").map(item => item.repo)
);

export const repos: PortfolioRepo[] = snapshot.repos.map(repo => ({
  name: repo.name,
  description:
    repo.description ||
    describedByReadme[repo.name] ||
    "No description published yet.",
  language: repo.language || "Docs",
  stars: repo.stars,
  status: repo.fork
    ? "fork"
    : building.has(repo.name)
      ? "building"
      : repo.homepage
        ? "live"
        : "source",
  category: repo.fork ? "Forks" : (categoryOf.get(repo.name) ?? "Experiments"),
  homepage: repo.homepage || undefined,
  topics: repo.topics,
  pushedAt: repo.pushedAt,
}));

export const categories = Array.from(
  new Set([...Object.keys(categoryMembers), "Experiments", "Forks"])
);

export const statusLabel: Record<RepoStatus, string> = {
  live: "Live demo",
  building: "Building",
  source: "Source",
  fork: "Fork",
};

export const repoUrl = (name: string) => `${profile.github}/${name}`;
export const findRepo = (name: string) =>
  repos.find(repo => repo.name.toLowerCase() === name.trim().toLowerCase());

export type GitHubTotals = {
  publicRepos: number;
  followers: number;
  following: number;
  stars: number;
  forks: number;
  lastPush: string;
  languages: { label: string; count: number }[];
};

export function totalsFrom(
  user: { followers: number; following: number; publicRepos: number },
  rows: {
    stars: number;
    forks: number;
    language: string;
    pushedAt: string;
  }[]
): GitHubTotals {
  const counts = new Map<string, number>();
  for (const { language } of rows) {
    if (language) counts.set(language, (counts.get(language) ?? 0) + 1);
  }
  return {
    publicRepos: user.publicRepos,
    followers: user.followers,
    following: user.following,
    stars: rows.reduce((sum, row) => sum + row.stars, 0),
    forks: rows.reduce((sum, row) => sum + row.forks, 0),
    lastPush: rows.reduce(
      (latest, row) => (row.pushedAt > latest ? row.pushedAt : latest),
      ""
    ),
    languages: Array.from(counts, ([label, count]) => ({ label, count })).sort(
      (a, b) => b.count - a.count || a.label.localeCompare(b.label)
    ),
  };
}

export const snapshotTotals = totalsFrom(snapshot.user, snapshot.repos);

/** Evaluates the milestone rules published in the profile repository. */
export function milestoneUnlocked(
  test: string,
  totals: GitHubTotals,
  now = Date.now()
) {
  const values: Record<string, number | boolean> = {
    repos: totals.publicRepos,
    stars: totals.stars,
    followers: totals.followers,
    languages: totals.languages.length,
    hasRust: totals.languages.some(item => item.label === "Rust"),
    pushedWithinDays: (now - Date.parse(totals.lastPush)) / 86_400_000,
  };
  const match = test.match(/^(\w+)(>=|<=|==)(\w+)$/);
  if (!match || !(match[1] in values)) return false;
  const value = values[match[1]];
  if (match[2] === "==") return String(value) === match[3];
  return match[2] === ">="
    ? Number(value) >= Number(match[3])
    : Number(value) <= Number(match[3]);
}

export const socials = [
  ["GitHub", "vincenzo-afk", "https://github.com/vincenzo-afk"],
  [
    "LinkedIn",
    "bharani-kumar",
    "https://www.linkedin.com/in/bharani-kumar-a13673327",
  ],
  ["Dev.to", "bharani_2007", "https://dev.to/bharani_2007"],
  ["Hugging Face", "bk2007", "https://huggingface.co/bk2007"],
  ["X / Twitter", "@abnormal84662", "https://x.com/abnormal84662"],
  ["Instagram", "@vinzo.verse", "https://www.instagram.com/vinzo.verse"],
  ["Threads", "@vinzo.verse", "https://www.threads.com/@vinzo.verse"],
  ["Facebook", "Bharani", "https://www.facebook.com/share/1HAeqiPzk6/"],
  ["Snapchat", "itsmebk17", "https://www.snapchat.com/add/itsmebk17"],
  [
    "Reddit",
    "u/Choice-Pickle-685",
    "https://www.reddit.com/user/Choice-Pickle-685",
  ],
  ["Twitch", "lumoraworks", "https://www.twitch.tv/lumoraworks"],
  ["Tumblr", "bharani2007", "https://www.tumblr.com/bharani2007"],
  ["Mastodon", "@vincenzoafk25", "https://mastodon.social/@vincenzoafk25"],
  ["Clubhouse", "@bharani71", "https://www.clubhouse.com/@bharani71"],
  [
    "Spotify",
    "bharani",
    "https://open.spotify.com/user/31fcwawdntcmjsc4ouelagjan7aa",
  ],
  ["Quora", "BHARANI-197", "https://www.quora.com/profile/BHARANI-197"],
  ["Bluesky", "bharani25", "https://bsky.app/profile/bharani25.bsky.social"],
  ["LINE", "Bharani", "https://line.me/ti/p/8vc-jZQeK9"],
  ["Discord", "Join server", "https://discord.gg/33H3eKr8n"],
  ["BeReal", "vinzo25", "https://bere.al/vinzo25"],
  ["Cerebral Valley", "bharani07", "https://cerebralvalley.ai/u/bharani07"],
  ["Parler", "Bharani07", "https://app.parler.com/Bharani07"],
] as const;

export const skills: Record<string, string[]> = {
  Languages: [
    "Python",
    "TypeScript",
    "JavaScript",
    "Rust",
    "Kotlin",
    "Dart",
    "Java",
    "C",
    "Bash",
    "HTML",
    "CSS",
  ],
  Frontend: [
    "React",
    "Next.js",
    "Tailwind CSS",
    "Vite",
    "shadcn/ui",
    "Framer Motion",
    "PixiJS",
  ],
  "Backend & Data": [
    "FastAPI",
    "Node.js",
    "Express",
    "Supabase",
    "PostgreSQL",
    "SQLite",
    "Redis",
    "MongoDB",
    "Firebase",
    "MySQL",
  ],
  "AI & ML": [
    "PyTorch",
    "TensorFlow",
    "Hugging Face",
    "Transformers",
    "RAG",
    "MCP",
    "LangChain",
    "OpenAI",
    "YOLO",
    "OpenCV",
    "scikit-learn",
    "Pandas",
    "NumPy",
  ],
  "DevOps & Tools": [
    "Docker",
    "Git",
    "GitHub Actions",
    "Linux",
    "Vercel",
    "Cloudflare",
    "Postman",
    "VS Code",
  ],
};

export const achievements = [
  [
    "Meta OpenEnv Hackathon 2026",
    "SocialGuard-RL",
    "Built and submitted",
    "RL environment for social media integrity moderation",
  ],
  [
    "Meta Llama Impact Hackathon 2026",
    "SocialGuard-RL",
    "Built and submitted",
    "Gym-compliant agents for spam, misinformation, and bot networks",
  ],
  [
    "Midnight Hackathon, AI track",
    "PrivatePulse-AI",
    "Built and submitted",
    "RAG document intelligence for confidential files",
  ],
] as const;
