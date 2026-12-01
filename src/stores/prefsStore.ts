import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ThemeDefinition } from "../themes/schema";
import { DEFAULT_DARK_THEME_ID, DEFAULT_LIGHT_THEME_ID } from "../themes/presets";

export type WorkspaceTabSession = {
  repositoryIds: string[];
  activeRepositoryId: string | null;
};

export type AppPrefs = {
  language: "pt-BR" | "en";
  /** Active theme ID, or `"system"` to follow OS dark/light preference. */
  themeId: string;
  systemDarkThemeId: string;
  systemLightThemeId: string;
  /** User-imported JSON themes persisted locally. */
  customThemes: ThemeDefinition[];
  relativeDates: boolean;
  showAvatars: boolean;
  confirmDangerous: boolean;
  enableTerminal: boolean;
  openLastRepoOnStart: boolean;
  graphCommitLimit: number;
  statusPollSeconds: number;
  terminalFontSize: number;
  terminalOpenByDefault: boolean;
  diffLayout: "unified" | "split";
  /** First-run wizard completed */
  onboardingComplete: boolean;
  /** Default folder for open/clone dialogs */
  projectsPath: string;
  /** Profile whose repositories are shown as the current workspace */
  workspaceProfileId: string;
  /** Open repository tabs and selected repository, stored separately for each workspace */
  workspaceTabSessions: Record<string, WorkspaceTabSession>;
  /** Check GitHub Releases for a newer version on startup */
  autoCheckUpdates: boolean;
  /** Version the user chose to skip in the update prompt */
  skippedUpdateVersion: string;
};

const defaults: AppPrefs = {
  language: "pt-BR",
  themeId: DEFAULT_DARK_THEME_ID,
  systemDarkThemeId: DEFAULT_DARK_THEME_ID,
  systemLightThemeId: DEFAULT_LIGHT_THEME_ID,
  customThemes: [],
  relativeDates: true,
  showAvatars: true,
  confirmDangerous: true,
  enableTerminal: true,
  openLastRepoOnStart: false,
  graphCommitLimit: 150,
  statusPollSeconds: 4,
  terminalFontSize: 12,
  terminalOpenByDefault: false,
  diffLayout: "unified",
  onboardingComplete: false,
  projectsPath: "",
  workspaceProfileId: "",
  workspaceTabSessions: {},
  autoCheckUpdates: true,
  skippedUpdateVersion: "",
};

type PrefsState = AppPrefs & {
  /** Epoch ms of last auto-save; UI flash only (not persisted). */
  prefsSavedAt: number | null;
  setPref: <K extends keyof AppPrefs>(key: K, value: AppPrefs[K]) => void;
  resetPrefs: () => void;
  clearPrefsSaved: () => void;
};

export const usePrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      ...defaults,
      prefsSavedAt: null,
      setPref: (key, value) =>
        set({ [key]: value, prefsSavedAt: Date.now() } as Partial<PrefsState>),
      resetPrefs: () =>
        set((s) => ({
          ...defaults,
          onboardingComplete: s.onboardingComplete,
          projectsPath: s.projectsPath,
          prefsSavedAt: Date.now(),
        })),
      clearPrefsSaved: () => set({ prefsSavedAt: null }),
    }),
    {
      name: "gitorade-prefs",
      partialize: (state) =>
        Object.fromEntries(
          (Object.keys(defaults) as (keyof AppPrefs)[]).map((key) => [key, state[key]]),
        ) as AppPrefs,
    },
  ),
);
