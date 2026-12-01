import { useEffect, useState } from "react";
import { usePrefsStore } from "../stores/prefsStore";
import {
  applyThemeToDocument,
  clearDynamicThemes,
  getAllThemes,
  registerTheme,
  resolveTheme,
  subscribeSystemColorScheme,
  subscribeThemes,
  SYSTEM_THEME_ID,
} from "./engine";
import type { ThemeDefinition } from "./schema";

/**
 * Keeps `document.documentElement` CSS variables and `color-scheme` synchronized
 * with user preferences, imported custom themes, plugin themes, and OS color scheme.
 */
export function useThemeSync(): ThemeDefinition {
  const themeId = usePrefsStore((s) => s.themeId);
  const systemDarkThemeId = usePrefsStore((s) => s.systemDarkThemeId);
  const systemLightThemeId = usePrefsStore((s) => s.systemLightThemeId);
  const customThemes = usePrefsStore((s) => s.customThemes);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    clearDynamicThemes("custom");
    for (const theme of customThemes) {
      try {
        registerTheme(theme, "custom");
      } catch {
        /* ignore malformed persisted theme */
      }
    }
  }, [customThemes]);

  useEffect(() => {
    const unsubThemes = subscribeThemes(() => setTick((n) => n + 1));
    const unsubSys = subscribeSystemColorScheme(() => {
      if (usePrefsStore.getState().themeId === SYSTEM_THEME_ID) {
        setTick((n) => n + 1);
      }
    });
    return () => {
      unsubThemes();
      unsubSys();
    };
  }, []);

  const activeTheme = resolveTheme(themeId, systemDarkThemeId, systemLightThemeId);

  useEffect(() => {
    applyThemeToDocument(activeTheme);
  }, [activeTheme, tick]);

  return activeTheme;
}

/** Reactive list of all available themes (built-in + custom + plugin). */
export function useAllThemes(): ThemeDefinition[] {
  const customThemes = usePrefsStore((s) => s.customThemes);
  const [list, setList] = useState<ThemeDefinition[]>(() => getAllThemes());

  useEffect(() => {
    setList(getAllThemes());
    return subscribeThemes(() => setList(getAllThemes()));
  }, [customThemes]);

  return list;
}
