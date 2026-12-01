import { BUILTIN_THEMES, DEFAULT_DARK_THEME_ID, DEFAULT_LIGHT_THEME_ID } from "./presets";
import { themeDefinitionSchema, type ThemeDefinition } from "./schema";

export const SYSTEM_THEME_ID = "system";

const dynamicThemes = new Map<string, ThemeDefinition>();
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) fn();
}

export function subscribeThemes(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function registerTheme(theme: ThemeDefinition, source: "custom" | "plugin" = "custom") {
  const parsed = themeDefinitionSchema.parse(theme);
  dynamicThemes.set(parsed.id, { ...parsed, builtin: false, source });
  notifyListeners();
}

export function unregisterTheme(id: string) {
  if (dynamicThemes.delete(id)) {
    notifyListeners();
  }
}

export function clearDynamicThemes(source?: "custom" | "plugin") {
  let changed = false;
  for (const [id, t] of dynamicThemes.entries()) {
    if (!source || t.source === source) {
      dynamicThemes.delete(id);
      changed = true;
    }
  }
  if (changed) notifyListeners();
}

export function getAllThemes(): ThemeDefinition[] {
  const map = new Map<string, ThemeDefinition>();
  for (const t of BUILTIN_THEMES) map.set(t.id, t);
  for (const t of dynamicThemes.values()) map.set(t.id, t);
  return Array.from(map.values());
}

export function getThemeById(id: string): ThemeDefinition | undefined {
  return dynamicThemes.get(id) ?? BUILTIN_THEMES.find((t) => t.id === id);
}

export function parseThemeJson(raw: string): ThemeDefinition {
  let obj: unknown;
  try {
    obj = JSON.parse(raw);
  } catch {
    throw new Error("Arquivo JSON inválido.");
  }
  const parsed = themeDefinitionSchema.parse(obj);
  return { ...parsed, builtin: false, source: "custom" };
}

export function prefersDarkScheme(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function resolveTheme(
  themeId: string,
  systemDarkThemeId = DEFAULT_DARK_THEME_ID,
  systemLightThemeId = DEFAULT_LIGHT_THEME_ID,
): ThemeDefinition {
  const effectiveId =
    themeId === SYSTEM_THEME_ID
      ? prefersDarkScheme()
        ? systemDarkThemeId
        : systemLightThemeId
      : themeId;

  return (
    getThemeById(effectiveId) ??
    getThemeById(DEFAULT_DARK_THEME_ID) ??
    BUILTIN_THEMES[0]!
  );
}

export function applyThemeToDocument(theme: ThemeDefinition): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  root.dataset.appearance = theme.appearance;
  root.style.colorScheme = theme.appearance;

  const t = theme.tokens;
  const vars: Record<string, string> = {
    "--color-bg-deep": t.bgDeep,
    "--color-bg": t.bg,
    "--color-bg-secondary": t.bgSecondary,
    "--color-surface": t.surface,
    "--color-surface-hover": t.surfaceHover,
    "--color-border": t.border,
    "--color-border-strong": t.borderStrong,
    "--color-text-strong": t.textStrong,
    "--color-text": t.text,
    "--color-text-muted": t.textMuted,
    "--color-text-subtle": t.textSubtle,
    "--color-primary": t.primary,
    "--color-primary-hover": t.primaryHover,
    "--color-primary-soft": t.primarySoft,
    "--color-primary-text": t.primaryText,
    "--color-accent": t.accent,
    "--color-brand-from": t.brandFrom,
    "--color-brand-to": t.brandTo,
    "--color-success": t.success,
    "--color-success-hover": t.successHover,
    "--color-danger": t.danger,
    "--color-warning": t.warning,
    "--color-info": t.info,
    "--color-branch-current": t.branchCurrent,
    "--color-branch-secondary": t.branchSecondary,
    "--color-merge": t.merge,
    "--color-rebase": t.rebase,
    "--color-scrollbar": t.scrollbar,
    "--color-scrollbar-hover": t.scrollbarHover,
    "--color-code-bg": t.codeBg,
    "--syntax-comment": t.syntaxComment,
    "--syntax-string": t.syntaxString,
    "--syntax-keyword": t.syntaxKeyword,
    "--syntax-number": t.syntaxNumber,
    "--syntax-punct": t.syntaxPunct,
    "--syntax-tag": t.syntaxTag,
    "--syntax-attr": t.syntaxAttr,
    "--syntax-type": t.syntaxType,
    "--syntax-func": t.syntaxFunc,
    "--syntax-plain": t.syntaxPlain,
    "--graph-lane-0": t.graphLanes[0],
    "--graph-lane-1": t.graphLanes[1],
    "--graph-lane-2": t.graphLanes[2],
    "--graph-lane-3": t.graphLanes[3],
    "--graph-lane-4": t.graphLanes[4],
    "--graph-lane-5": t.graphLanes[5],
    "--graph-lane-6": t.graphLanes[6],
  };

  for (const [k, v] of Object.entries(vars)) {
    root.style.setProperty(k, v);
  }
}

export function subscribeSystemColorScheme(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const handler = () => onChange();
  if (typeof mq.addEventListener === "function") {
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }
  mq.addListener(handler);
  return () => mq.removeListener(handler);
}
