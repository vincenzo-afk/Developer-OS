// Every desktop preference is declared once here. Validation, the Settings app,
// the `config` shell command, and import/export are all driven by this schema.
import { useSyncExternalStore } from "react";
import { themes } from "./themes";
import { wallpapers } from "./wallpapers";

type Choice = {
  kind: "choice";
  label: string;
  options: Record<string, string>;
  default: string;
};
type Range = {
  kind: "range";
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
  default: number;
};
type Toggle = { kind: "toggle"; label: string; default: boolean };
type Accent = { kind: "accent"; label: string; default: string };
export type Field = Choice | Range | Toggle | Accent;

const choice = <T extends Record<string, string>>(
  label: string,
  options: T,
  fallback: keyof T & string
) => ({ kind: "choice" as const, label, options, default: fallback });
const range = (
  label: string,
  fallback: number,
  min: number,
  max: number,
  step: number,
  unit: string
): Range => ({ kind: "range", label, default: fallback, min, max, step, unit });
const toggle = (label: string, fallback: boolean): Toggle => ({
  kind: "toggle",
  label,
  default: fallback,
});

const labels = <T extends Record<string, { label: string }>>(source: T) =>
  Object.fromEntries(
    Object.entries(source).map(([id, item]) => [id, item.label])
  ) as Record<keyof T & string, string>;

export const schema = {
  theme: choice("Theme", labels(themes), "kali-dark"),
  accent: { kind: "accent", label: "Accent colour", default: "auto" } as Accent,
  uiFont: choice(
    "Interface font",
    {
      cantarell: "Cantarell",
      plex: "IBM Plex Sans",
      system: "System UI",
      mono: "Same as terminal",
    },
    "cantarell"
  ),
  uiScale: range("Interface scale", 100, 85, 130, 5, "%"),
  iconStyle: choice(
    "Icon style",
    { tile: "Colour tiles", mono: "Accent tiles", outline: "Outline" },
    "tile"
  ),

  wallpaper: choice("Wallpaper", labels(wallpapers), "facet"),
  wallpaperDim: range("Dim wallpaper", 0, 0, 80, 5, "%"),

  panelPosition: choice("Position", { top: "Top", bottom: "Bottom" }, "top"),
  panelSize: range("Height", 32, 28, 52, 2, "px"),
  panelOpacity: range("Opacity", 96, 40, 100, 2, "%"),
  panelAutohide: toggle("Hide until hovered", false),
  panelLaunchers: toggle("Show launchers", true),
  panelLabels: toggle("Show window titles", true),
  panelPager: toggle("Show workspace switcher", true),
  clock: choice(
    "Clock",
    { h24: "24-hour", h24s: "24-hour with seconds", h12: "12-hour" },
    "h24"
  ),
  clockDate: toggle("Show date", true),

  buttonSide: choice("Button side", { right: "Right", left: "Left" }, "right"),
  buttonStyle: choice(
    "Button style",
    { kali: "Kali", dots: "Coloured dots", flat: "Flat" },
    "kali"
  ),
  titleAlign: choice(
    "Title alignment",
    { center: "Centre", left: "Left" },
    "center"
  ),
  windowRadius: range("Corner radius", 8, 0, 16, 1, "px"),
  windowOpacity: range("Opacity", 100, 70, 100, 2, "%"),
  windowBlur: toggle("Blur behind translucent windows", true),
  windowShadow: toggle("Drop shadow", true),
  edgeSnap: toggle("Snap at screen edges", true),
  menuBars: toggle("Show menu bars", true),

  workspaces: range("Workspaces", 4, 1, 6, 1, ""),
  desktopIcons: toggle("Show icons", true),
  desktopIconSize: range("Icon size", 48, 36, 72, 4, "px"),
  desktopIconSide: choice(
    "Icon side",
    { left: "Left", right: "Right" },
    "left"
  ),
  conky: toggle("Show system monitor", true),

  termScheme: choice(
    "Colour scheme",
    { auto: "Follow theme", ...labels(themes) },
    "auto"
  ),
  termFont: choice(
    "Font",
    {
      fira: "Fira Code",
      jetbrains: "JetBrains Mono",
      plexmono: "IBM Plex Mono",
      system: "System monospace",
    },
    "fira"
  ),
  termSize: range("Font size", 14, 11, 22, 1, "px"),
  termOpacity: range("Background opacity", 96, 50, 100, 2, "%"),
  prompt: choice(
    "Prompt",
    {
      kali: "Two-line",
      oneline: "One-line",
      root: "Root",
      minimal: "Minimal",
    },
    "kali"
  ),
  cursor: choice(
    "Cursor",
    { block: "Block", bar: "Bar", underline: "Underline" },
    "block"
  ),
  cursorBlink: toggle("Blinking cursor", true),
  greeting: toggle("Print neofetch on start", true),

  motion: choice(
    "Animation",
    { full: "Full", fast: "Fast", off: "Off" },
    "full"
  ),
  scanlines: toggle("CRT scanlines", false),
  bootScreen: toggle("Boot sequence", true),
  sound: toggle("Interface sounds", false),
  volume: range("Volume", 50, 0, 100, 5, "%"),
} satisfies Record<string, Field>;

export type ConfigKey = keyof typeof schema;
export type Config = {
  [K in ConfigKey]: (typeof schema)[K] extends {
    kind: "choice";
    options: infer O;
  }
    ? keyof O & string
    : (typeof schema)[K]["default"];
};

export const sections: { id: string; label: string; keys: ConfigKey[] }[] = [
  {
    id: "appearance",
    label: "Appearance",
    keys: ["theme", "accent", "uiFont", "uiScale", "iconStyle"],
  },
  { id: "wallpaper", label: "Wallpaper", keys: ["wallpaper", "wallpaperDim"] },
  {
    id: "panel",
    label: "Panel",
    keys: [
      "panelPosition",
      "panelSize",
      "panelOpacity",
      "panelAutohide",
      "panelLaunchers",
      "panelLabels",
      "panelPager",
      "clock",
      "clockDate",
    ],
  },
  {
    id: "windows",
    label: "Windows",
    keys: [
      "buttonSide",
      "buttonStyle",
      "titleAlign",
      "windowRadius",
      "windowOpacity",
      "windowBlur",
      "windowShadow",
      "edgeSnap",
      "menuBars",
    ],
  },
  {
    id: "desktop",
    label: "Desktop",
    keys: [
      "workspaces",
      "desktopIcons",
      "desktopIconSize",
      "desktopIconSide",
      "conky",
    ],
  },
  {
    id: "terminal",
    label: "Terminal",
    keys: [
      "termScheme",
      "termFont",
      "termSize",
      "termOpacity",
      "prompt",
      "cursor",
      "cursorBlink",
      "greeting",
    ],
  },
  {
    id: "effects",
    label: "Effects & sound",
    keys: ["motion", "scanlines", "bootScreen", "sound", "volume"],
  },
];

export const defaults = Object.fromEntries(
  Object.entries(schema).map(([key, field]) => [key, field.default])
) as Config;

export const presets: Record<
  string,
  { label: string; note: string; config: Partial<Config> }
> = {
  kali: { label: "Kali Dark", note: "The default desktop", config: {} },
  light: {
    label: "Kali Light",
    note: "Daylight palette",
    config: { theme: "kali-light", wallpaper: "contour" },
  },
  purple: {
    label: "Kali Purple",
    note: "Blue-team violet",
    config: { theme: "kali-purple", wallpaper: "constellation" },
  },
  backtrack: {
    label: "BackTrack",
    note: "Red, square, root prompt",
    config: {
      theme: "backtrack",
      wallpaper: "circuit",
      prompt: "root",
      windowRadius: 0,
      panelPosition: "bottom",
      buttonStyle: "flat",
    },
  },
  phosphor: {
    label: "Phosphor",
    note: "Green CRT with digital rain",
    config: {
      theme: "phosphor",
      wallpaper: "rain",
      scanlines: true,
      uiFont: "mono",
      iconStyle: "outline",
      windowRadius: 0,
      windowOpacity: 90,
      buttonStyle: "flat",
    },
  },
  nord: {
    label: "Nord",
    note: "Muted, left-hand buttons",
    config: {
      theme: "nord",
      wallpaper: "ridge",
      buttonSide: "left",
      buttonStyle: "dots",
      iconStyle: "mono",
      windowRadius: 12,
    },
  },
  dracula: {
    label: "Dracula",
    note: "Violet on slate",
    config: { theme: "dracula", wallpaper: "hex", buttonStyle: "dots" },
  },
  gruvbox: {
    label: "Gruvbox",
    note: "Warm and square",
    config: {
      theme: "gruvbox",
      wallpaper: "contour",
      windowRadius: 2,
      termFont: "jetbrains",
      iconStyle: "mono",
    },
  },
  undercover: {
    label: "Undercover",
    note: "Looks like an office PC",
    config: {
      theme: "undercover",
      wallpaper: "plain",
      panelPosition: "bottom",
      panelSize: 40,
      titleAlign: "left",
      buttonStyle: "flat",
      windowRadius: 4,
      uiFont: "system",
      prompt: "minimal",
      conky: false,
      greeting: false,
    },
  },
};

/** Returns the value if it is valid for the field, otherwise undefined. */
export function parseValue(key: ConfigKey, value: unknown) {
  const field: Field = schema[key];
  switch (field.kind) {
    case "choice":
      return typeof value === "string" && Object.hasOwn(field.options, value)
        ? value
        : undefined;
    case "range":
      return typeof value === "number" &&
        Number.isFinite(value) &&
        value >= field.min &&
        value <= field.max
        ? value
        : undefined;
    case "toggle":
      return typeof value === "boolean" ? value : undefined;
    case "accent":
      return typeof value === "string" &&
        (value === "auto" || /^#[0-9a-f]{6}$/i.test(value))
        ? value
        : undefined;
  }
}

/** Converts shell text such as "on", "12" or "nord" to a typed value. */
export function parseText(key: ConfigKey, text: string) {
  const field: Field = schema[key];
  if (field.kind === "toggle") {
    if (/^(on|true|yes|1)$/i.test(text)) return true;
    if (/^(off|false|no|0)$/i.test(text)) return false;
    return undefined;
  }
  return parseValue(key, field.kind === "range" ? Number(text) : text);
}

export function allowedValues(key: ConfigKey) {
  const field: Field = schema[key];
  if (field.kind === "choice") return Object.keys(field.options).join(" | ");
  if (field.kind === "range") return `${field.min}-${field.max}`;
  return field.kind === "toggle" ? "on | off" : "auto | #rrggbb";
}

/** Keeps valid known keys and fills everything else from the defaults. */
export function sanitizeConfig(input: unknown): Config {
  const source =
    input && typeof input === "object" && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    (Object.keys(schema) as ConfigKey[]).map(key => [
      key,
      parseValue(key, source[key]) ?? defaults[key],
    ])
  ) as Config;
}

const STORAGE_KEY = "developer-os-config-v2";

function load(): Config {
  try {
    return sanitizeConfig(
      JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}")
    );
  } catch {
    return defaults;
  }
}

let current: Config | undefined;
const listeners = new Set<() => void>();

export const getConfig = () => (current ??= load());

export function setConfig(changes: Partial<Config>) {
  current = sanitizeConfig({ ...getConfig(), ...changes });
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Storage can be blocked. The change still applies for this visit.
  }
  listeners.forEach(listener => listener());
}

export const resetConfig = () => setConfig(defaults);
export const applyPreset = (id: string) =>
  setConfig({ ...defaults, ...presets[id].config });

const BACKUP_KEY = "developer-os-before-undercover";

/** Switches to the office look and back, keeping the settings used before. */
export function toggleUndercover() {
  const active = getConfig().theme === "undercover";
  try {
    if (active) {
      const saved = window.localStorage.getItem(BACKUP_KEY);
      setConfig(saved ? sanitizeConfig(JSON.parse(saved)) : defaults);
      return;
    }
    window.localStorage.setItem(BACKUP_KEY, JSON.stringify(getConfig()));
  } catch {
    if (active) return resetConfig();
  }
  setConfig(presets.undercover.config);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export const useConfig = () => useSyncExternalStore(subscribe, getConfig);
