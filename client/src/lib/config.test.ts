import { describe, expect, it } from "vitest";
import {
  defaults,
  parseText,
  parseValue,
  presets,
  sanitizeConfig,
  schema,
  sections,
  type ConfigKey,
} from "./config";
import { readableOn, themes } from "./themes";

const keys = Object.keys(schema) as ConfigKey[];

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(at => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

describe("desktop config", () => {
  it("has valid defaults and shows every setting exactly once", () => {
    for (const key of keys)
      expect(parseValue(key, defaults[key])).toBe(defaults[key]);
    expect(sections.flatMap(section => section.keys).sort()).toEqual(
      [...keys].sort()
    );
  });

  it("only ships presets made of valid values", () => {
    for (const { config } of Object.values(presets)) {
      expect(sanitizeConfig(config)).toEqual({ ...defaults, ...config });
    }
  });

  it("drops unknown keys and replaces invalid values with defaults", () => {
    const config = sanitizeConfig({
      theme: "nord",
      termSize: 900,
      sound: "yes",
      accent: "red; } body { display: none",
      wallpaper: "constructor",
      evil: true,
    });
    expect(config).toEqual({ ...defaults, theme: "nord" });
    for (const input of [null, [], "text", 4]) {
      expect(sanitizeConfig(input)).toEqual(defaults);
    }
  });

  it("parses the text forms used by the config command", () => {
    expect(parseText("scanlines", "on")).toBe(true);
    expect(parseText("scanlines", "maybe")).toBeUndefined();
    expect(parseText("termSize", "18")).toBe(18);
    expect(parseText("termSize", "18px")).toBeUndefined();
    expect(parseText("accent", "#ff0066")).toBe("#ff0066");
  });

  it("keeps text readable in every theme", () => {
    for (const [id, theme] of Object.entries(themes)) {
      expect(contrast(theme.text, theme.window), `${id} text`).toBeGreaterThan(
        7
      );
      expect(contrast(theme.dim, theme.window), `${id} dim`).toBeGreaterThan(
        4.5
      );
      expect(
        contrast(readableOn(theme.accent), theme.accent),
        `${id} accent`
      ).toBeGreaterThan(4.5);
    }
  });
});
