import { lazy, type ComponentType, type LazyExoticComponent } from "react";
import {
  Activity,
  Bot,
  Calculator,
  CloudSun,
  Cpu,
  Crosshair,
  FilePenLine,
  Folder,
  FolderGit2,
  Github,
  Globe,
  Mail,
  Settings,
  Share2,
  SquareTerminal,
  Trophy,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { Win } from "@/lib/windowManager";

export type AppProps = { win: Win<AppId>; active: boolean };
type AppView = LazyExoticComponent<ComponentType<AppProps>>;

export type AppMeta = {
  title: string;
  command: string;
  about: string;
  category: CategoryId;
  icon: LucideIcon;
  color: string;
  size: { w: number; h: number };
  view: AppView;
};

export const menuCategories = {
  identity: "01 - Identity",
  projects: "02 - Projects",
  intel: "03 - Intelligence",
  contact: "04 - Contact",
  system: "05 - System",
} as const;
export type CategoryId = keyof typeof menuCategories;

export const appIds = [
  "terminal",
  "files",
  "about",
  "projects",
  "missions",
  "toolchain",
  "github",
  "achievements",
  "socials",
  "assistant",
  "contact",
  "browser",
  "settings",
  "editor",
  "taskmanager",
  "calculator",
  "weather",
] as const;
export type AppId = (typeof appIds)[number];
export const isAppId = (value: string): value is AppId =>
  (appIds as readonly string[]).includes(value);

export const apps: Record<AppId, AppMeta> = {
  terminal: {
    title: "Terminal",
    command: "qterminal",
    about: "Explore the portfolio from a shell",
    category: "system",
    icon: SquareTerminal,
    color: "#3a4256",
    size: { w: 860, h: 540 },
    view: lazy(() => import("@/apps/Terminal")),
  },
  files: {
    title: "File Manager",
    command: "thunar",
    about: "Browse projects, missions and notes",
    category: "system",
    icon: Folder,
    color: "#2d6fd6",
    size: { w: 940, h: 580 },
    view: lazy(() => import("@/apps/Files")),
  },
  about: {
    title: "Profile",
    command: "profile",
    about: "Who Bharani is and what is next",
    category: "identity",
    icon: UserRound,
    color: "#0f7f8c",
    size: { w: 880, h: 600 },
    view: lazy(() => import("@/apps/About")),
  },
  projects: {
    title: "Projects",
    command: "repos",
    about: "Every public repository, searchable",
    category: "projects",
    icon: FolderGit2,
    color: "#b4552d",
    size: { w: 1000, h: 640 },
    view: lazy(() => import("@/apps/Projects")),
  },
  missions: {
    title: "Mission Control",
    command: "mission-control",
    about: "Flagship builds, research and quests",
    category: "projects",
    icon: Crosshair,
    color: "#a8324a",
    size: { w: 940, h: 620 },
    view: lazy(() => import("@/apps/Missions")),
  },
  toolchain: {
    title: "Toolchain",
    command: "toolchain",
    about: "Languages, frameworks and tools",
    category: "identity",
    icon: Cpu,
    color: "#6b4bc4",
    size: { w: 820, h: 560 },
    view: lazy(() => import("@/apps/Toolchain")),
  },
  github: {
    title: "GitHub Monitor",
    command: "gitmon",
    about: "Totals, languages and recent activity",
    category: "intel",
    icon: Github,
    color: "#4b5468",
    size: { w: 880, h: 600 },
    view: lazy(() => import("@/apps/GitHub")),
  },
  achievements: {
    title: "Achievements",
    command: "trophies",
    about: "Hackathons and milestones",
    category: "identity",
    icon: Trophy,
    color: "#96690b",
    size: { w: 780, h: 560 },
    view: lazy(() => import("@/apps/Achievements")),
  },
  socials: {
    title: "Network",
    command: "netmap",
    about: "Every public account",
    category: "contact",
    icon: Share2,
    color: "#1f7a4d",
    size: { w: 780, h: 560 },
    view: lazy(() => import("@/apps/Socials")),
  },
  assistant: {
    title: "Assistant",
    command: "assistant",
    about: "Ask about the portfolio, with sources",
    category: "intel",
    icon: Bot,
    color: "#7a3fb0",
    size: { w: 760, h: 600 },
    view: lazy(() => import("@/apps/Assistant")),
  },
  contact: {
    title: "Contact",
    command: "mail",
    about: "Send Bharani a message",
    category: "contact",
    icon: Mail,
    color: "#b03a6f",
    size: { w: 660, h: 580 },
    view: lazy(() => import("@/apps/Contact")),
  },
  browser: {
    title: "Web Browser",
    command: "browser",
    about: "Search and browse the web",
    category: "intel",
    icon: Globe,
    color: "#c2571a",
    size: { w: 1040, h: 660 },
    view: lazy(() => import("@/apps/Browser")),
  },
  settings: {
    title: "Settings",
    command: "settings",
    about: "Themes, panel, windows, terminal and more",
    category: "system",
    icon: Settings,
    color: "#566074",
    size: { w: 900, h: 640 },
    view: lazy(() => import("@/apps/Settings")),
  },
  editor: {
    title: "Text Editor",
    command: "mousepad",
    about: "Write and save text files",
    category: "system",
    icon: FilePenLine,
    color: "#4a7a5c",
    size: { w: 760, h: 540 },
    view: lazy(() => import("@/apps/Editor")),
  },
  taskmanager: {
    title: "Task Manager",
    command: "xfce4-taskmanager",
    about: "See and close running programs",
    category: "system",
    icon: Activity,
    color: "#8a4b2d",
    size: { w: 680, h: 480 },
    view: lazy(() => import("@/apps/TaskManager")),
  },
  calculator: {
    title: "Calculator",
    command: "calculator",
    about: "Arithmetic with history",
    category: "system",
    icon: Calculator,
    color: "#3b6e8f",
    size: { w: 360, h: 520 },
    view: lazy(() => import("@/apps/Calculator")),
  },
  weather: {
    title: "Weather",
    command: "weather",
    about: "Local conditions, on request",
    category: "system",
    icon: CloudSun,
    color: "#2a7ea6",
    size: { w: 620, h: 440 },
    view: lazy(() => import("@/apps/Weather")),
  },
};

export const launchers: AppId[] = ["terminal", "files", "browser", "projects"];
export const desktopApps: AppId[] = [
  "files",
  "terminal",
  "about",
  "projects",
  "missions",
  "browser",
  "contact",
  "settings",
];
