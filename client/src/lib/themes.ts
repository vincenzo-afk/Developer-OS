export type TerminalColors = {
  bg: string;
  fg: string;
  red: string;
  green: string;
  yellow: string;
  blue: string;
  magenta: string;
  cyan: string;
};

export type Theme = {
  label: string;
  mode: "dark" | "light";
  accent: string;
  desktop: string;
  panel: string;
  window: string;
  surface: string;
  raised: string;
  line: string;
  text: string;
  dim: string;
  terminal: TerminalColors;
};

const kaliTerminal: TerminalColors = {
  bg: "#1c1e26",
  fg: "#f1f3f8",
  red: "#ff6b6b",
  green: "#47d4b9",
  yellow: "#fea44c",
  blue: "#4f94ff",
  magenta: "#c07bea",
  cyan: "#49aee6",
};

export const themes = {
  "kali-dark": {
    label: "Kali Dark",
    mode: "dark",
    accent: "#367bf0",
    desktop: "#0d1220",
    panel: "#171920",
    window: "#1f2229",
    surface: "#262933",
    raised: "#30343f",
    line: "#3b404d",
    text: "#eceef4",
    dim: "#a3aabb",
    terminal: kaliTerminal,
  },
  "kali-light": {
    label: "Kali Light",
    mode: "light",
    accent: "#2a67d4",
    desktop: "#bccbe4",
    panel: "#e6e9ef",
    window: "#f7f8fa",
    surface: "#ffffff",
    raised: "#e9ecf2",
    line: "#ccd2dd",
    text: "#20242e",
    dim: "#5a6274",
    terminal: {
      bg: "#ffffff",
      fg: "#20242e",
      red: "#b3261e",
      green: "#0b7564",
      yellow: "#945400",
      blue: "#1f5fcc",
      magenta: "#8432ae",
      cyan: "#066a96",
    },
  },
  "kali-purple": {
    label: "Kali Purple",
    mode: "dark",
    accent: "#a06bff",
    desktop: "#140d24",
    panel: "#19142a",
    window: "#211b35",
    surface: "#2a2342",
    raised: "#352d52",
    line: "#463c68",
    text: "#f0ecfa",
    dim: "#b0a6cb",
    terminal: { ...kaliTerminal, bg: "#1b152c", blue: "#a987ff" },
  },
  backtrack: {
    label: "BackTrack",
    mode: "dark",
    accent: "#d8433b",
    desktop: "#120708",
    panel: "#120f10",
    window: "#1b1718",
    surface: "#241f20",
    raised: "#302829",
    line: "#453839",
    text: "#f3eeee",
    dim: "#b8a9a9",
    terminal: { ...kaliTerminal, bg: "#0f0c0c", green: "#8fce6a" },
  },
  phosphor: {
    label: "Phosphor",
    mode: "dark",
    accent: "#3ddc6d",
    desktop: "#020a05",
    panel: "#05100a",
    window: "#08160e",
    surface: "#0d1f14",
    raised: "#142c1d",
    line: "#1f4530",
    text: "#c9f5d6",
    dim: "#7fb893",
    terminal: {
      bg: "#030b06",
      fg: "#a8f0bd",
      red: "#ff8a7a",
      green: "#3ddc6d",
      yellow: "#d8e26a",
      blue: "#58d6a0",
      magenta: "#8ee3b4",
      cyan: "#6ff0c8",
    },
  },
  nord: {
    label: "Nord",
    mode: "dark",
    accent: "#88c0d0",
    desktop: "#242933",
    panel: "#292e39",
    window: "#2e3440",
    surface: "#3b4252",
    raised: "#434c5e",
    line: "#4c566a",
    text: "#eceff4",
    dim: "#b6bfd0",
    terminal: {
      bg: "#2e3440",
      fg: "#e5e9f0",
      red: "#e08a93",
      green: "#a3be8c",
      yellow: "#ebcb8b",
      blue: "#81a1c1",
      magenta: "#c4a0be",
      cyan: "#88c0d0",
    },
  },
  dracula: {
    label: "Dracula",
    mode: "dark",
    accent: "#bd93f9",
    desktop: "#191a21",
    panel: "#1e1f29",
    window: "#282a36",
    surface: "#313341",
    raised: "#3d4052",
    line: "#4d5168",
    text: "#f8f8f2",
    dim: "#b3b8d0",
    terminal: {
      bg: "#282a36",
      fg: "#f8f8f2",
      red: "#ff7070",
      green: "#50fa7b",
      yellow: "#f1fa8c",
      blue: "#bd93f9",
      magenta: "#ff79c6",
      cyan: "#8be9fd",
    },
  },
  gruvbox: {
    label: "Gruvbox",
    mode: "dark",
    accent: "#d79921",
    desktop: "#1d2021",
    panel: "#1d2021",
    window: "#282828",
    surface: "#32302f",
    raised: "#3c3836",
    line: "#504945",
    text: "#ebdbb2",
    dim: "#bdae93",
    terminal: {
      bg: "#282828",
      fg: "#ebdbb2",
      red: "#fb6a55",
      green: "#b8bb26",
      yellow: "#fabd2f",
      blue: "#83a598",
      magenta: "#d3869b",
      cyan: "#8ec07c",
    },
  },
  undercover: {
    label: "Undercover",
    mode: "light",
    accent: "#0a64ad",
    desktop: "#0b3a66",
    panel: "#dfe5ec",
    window: "#ffffff",
    surface: "#f4f6f8",
    raised: "#e6eaef",
    line: "#c9d0d8",
    text: "#1b1f24",
    dim: "#555e69",
    terminal: {
      bg: "#0c0c0c",
      fg: "#e4e4e4",
      red: "#f06a72",
      green: "#4ec94e",
      yellow: "#e8d44d",
      blue: "#6aa8ff",
      magenta: "#d18ae0",
      cyan: "#61d6d6",
    },
  },
} satisfies Record<string, Theme>;

export type ThemeId = keyof typeof themes;

/** Black or white, whichever is more readable on the given background. */
export function readableOn(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map(at => parseInt(hex.slice(at, at + 2), 16) / 255)
    .map(value =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
    );
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= (luminance + 0.05) / 0.05
    ? "#ffffff"
    : "#000000";
}
