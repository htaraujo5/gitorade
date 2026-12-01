import { describe, expect, it, beforeEach } from "vitest";
import { BUILTIN_THEMES, DEFAULT_DARK_THEME_ID, DEFAULT_LIGHT_THEME_ID } from "./presets";
import {
  applyThemeToDocument,
  clearDynamicThemes,
  getAllThemes,
  parseThemeJson,
  registerTheme,
  resolveTheme,
  unregisterTheme,
} from "./engine";

describe("themes engine", () => {
  beforeEach(() => {
    clearDynamicThemes();
  });

  it("includes all 7 built-in curated themes", () => {
    const ids = BUILTIN_THEMES.map((t) => t.id);
    expect(ids).toContain("gitorade-dark");
    expect(ids).toContain("gitorade-light");
    expect(ids).toContain("ubuntu-yaru");
    expect(ids).toContain("dracula");
    expect(ids).toContain("catppuccin-mocha");
    expect(ids).toContain("nord");
    expect(ids).toContain("tokyo-night");
    expect(BUILTIN_THEMES).toHaveLength(7);
  });

  it("falls back to default dark theme for unknown theme id", () => {
    const resolved = resolveTheme("non-existent-theme");
    expect(resolved.id).toBe(DEFAULT_DARK_THEME_ID);
  });

  it("validates and registers custom JSON themes", () => {
    const base = BUILTIN_THEMES[0]!;
    const json = JSON.stringify({
      ...base,
      id: "my-custom-theme",
      name: "My Custom Theme",
    });
    const parsed = parseThemeJson(json);
    expect(parsed.id).toBe("my-custom-theme");
    expect(parsed.source).toBe("custom");

    registerTheme(parsed, "custom");
    expect(getAllThemes().some((t) => t.id === "my-custom-theme")).toBe(true);

    unregisterTheme("my-custom-theme");
    expect(getAllThemes().some((t) => t.id === "my-custom-theme")).toBe(false);
  });

  it("rejects invalid JSON or invalid color values", () => {
    expect(() => parseThemeJson("{not-json")).toThrow();
    const base = BUILTIN_THEMES[0]!;
    expect(() =>
      parseThemeJson(
        JSON.stringify({
          ...base,
          id: "INVALID ID WITH SPACES",
        }),
      ),
    ).toThrow();
  });

  it("applies CSS variables and colorScheme to documentElement", () => {
    const light = resolveTheme(DEFAULT_LIGHT_THEME_ID);
    applyThemeToDocument(light);
    expect(document.documentElement.dataset.theme).toBe("gitorade-light");
    expect(document.documentElement.dataset.appearance).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(document.documentElement.style.getPropertyValue("--color-bg")).toBe(light.tokens.bg);
    expect(document.documentElement.style.getPropertyValue("--syntax-keyword")).toBe(
      light.tokens.syntaxKeyword,
    );
  });
});
