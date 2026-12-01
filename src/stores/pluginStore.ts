import { create } from "zustand";
import * as api from "../lib/api";
import { BUILTIN_PLUGINS } from "../plugins/builtin";
import type { LinkPatternRule, PluginContributes, RegisteredPlugin } from "../plugins/types";
import { clearDynamicThemes, registerTheme } from "../themes/engine";
import { themeDefinitionSchema } from "../themes/schema";

function defaultConfigFor(
  plugin: Omit<RegisteredPlugin, "enabled" | "config">,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of plugin.settingsSchema ?? []) {
    out[field.key] = field.defaultValue;
  }
  return out;
}

function parseConfigJson(
  raw: string | undefined,
  fallback: Record<string, unknown>,
): Record<string, unknown> {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { ...fallback, ...(parsed as Record<string, unknown>) };
    }
  } catch {
    /* ignore malformed json */
  }
  return fallback;
}

function parseExternalContributes(raw: unknown): PluginContributes {
  if (!raw || typeof raw !== "object") return {};
  const obj = raw as Record<string, unknown>;
  const out: PluginContributes = {};

  if (Array.isArray(obj.themes)) {
    const validThemes = [];
    for (const item of obj.themes) {
      const parsed = themeDefinitionSchema.safeParse(item);
      if (parsed.success) {
        validThemes.push({ ...parsed.data, builtin: false, source: "plugin" as const });
      }
    }
    if (validThemes.length > 0) out.themes = validThemes;
  }

  if (Array.isArray(obj.linkPatterns)) {
    const rules: LinkPatternRule[] = [];
    for (const item of obj.linkPatterns) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as Record<string, unknown>).pattern === "string" &&
        typeof (item as Record<string, unknown>).urlTemplate === "string"
      ) {
        const r = item as Record<string, unknown>;
        rules.push({
          id: typeof r.id === "string" ? r.id : `rule-${rules.length}`,
          label: typeof r.label === "string" ? r.label : "Link",
          pattern: r.pattern as string,
          urlTemplate: r.urlTemplate as string,
        });
      }
    }
    if (rules.length > 0) out.linkPatterns = rules;
  }

  return out;
}

function syncPluginThemes(plugins: RegisteredPlugin[]) {
  clearDynamicThemes("plugin");
  for (const p of plugins) {
    if (!p.enabled || !p.contributes.themes) continue;
    for (const th of p.contributes.themes) {
      try {
        registerTheme(th, "plugin");
      } catch {
        /* ignore invalid theme */
      }
    }
  }
}

type PluginStoreState = {
  plugins: RegisteredPlugin[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  pluginsDirectory: string | null;
  loadPlugins: () => Promise<void>;
  setPluginEnabled: (pluginId: string, enabled: boolean) => Promise<void>;
  updatePluginConfig: (pluginId: string, patch: Record<string, unknown>) => Promise<void>;
  installFromFolder: (folderPath: string) => Promise<void>;
  uninstallPlugin: (pluginId: string) => Promise<void>;
};

const initialBuiltinState: RegisteredPlugin[] = BUILTIN_PLUGINS.map((p) => ({
  ...p,
  enabled: Boolean(p.defaultEnabled),
  config: defaultConfigFor(p),
}));

export const usePluginStore = create<PluginStoreState>((set, get) => ({
  plugins: initialBuiltinState,
  loaded: false,
  loading: false,
  error: null,
  pluginsDirectory: null,

  loadPlugins: async () => {
    set({ loading: true, error: null });
    try {
      const [[installed, states], dir] = await Promise.all([api.listPlugins(), api.pluginsDir()]);
      const stateById = new Map(states.map((s) => [s.pluginId, s]));

      const builtins: RegisteredPlugin[] = BUILTIN_PLUGINS.map((p) => {
        const saved = stateById.get(p.id);
        const fallback = defaultConfigFor(p);
        return {
          ...p,
          enabled: saved ? saved.enabled : Boolean(p.defaultEnabled),
          config: parseConfigJson(saved?.configJson, fallback),
        };
      });

      const builtinIds = new Set(builtins.map((b) => b.id));
      const external: RegisteredPlugin[] = installed
        .filter((i) => !builtinIds.has(i.manifest.id))
        .map((i) => {
          const saved = stateById.get(i.manifest.id);
          return {
            id: i.manifest.id,
            name: i.manifest.name,
            version: i.manifest.version,
            description: i.manifest.description,
            author: i.manifest.author || "Comunidade",
            builtin: false,
            installPath: i.path,
            permissions: i.manifest.permissions,
            contributes: parseExternalContributes(i.manifest.contributes),
            enabled: saved ? saved.enabled : false,
            config: parseConfigJson(saved?.configJson, {}),
          };
        });

      const merged = [...builtins, ...external];
      syncPluginThemes(merged);
      set({ plugins: merged, loaded: true, loading: false, pluginsDirectory: dir });
    } catch (err) {
      set({
        loading: false,
        loaded: true,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },

  setPluginEnabled: async (pluginId, enabled) => {
    await api.setPluginEnabled(pluginId, enabled);
    const next = get().plugins.map((p) => (p.id === pluginId ? { ...p, enabled } : p));
    syncPluginThemes(next);
    set({ plugins: next });
  },

  updatePluginConfig: async (pluginId, patch) => {
    const current = get().plugins.find((p) => p.id === pluginId);
    if (!current) return;
    const nextConfig = { ...current.config, ...patch };
    await api.setPluginConfig(pluginId, JSON.stringify(nextConfig));
    const next = get().plugins.map((p) => (p.id === pluginId ? { ...p, config: nextConfig } : p));
    set({ plugins: next });
  },

  installFromFolder: async (folderPath) => {
    set({ error: null });
    await api.installPluginFolder(folderPath);
    await get().loadPlugins();
  },

  uninstallPlugin: async (pluginId) => {
    set({ error: null });
    await api.uninstallPlugin(pluginId);
    await get().loadPlugins();
  },
}));
