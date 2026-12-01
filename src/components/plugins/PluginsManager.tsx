import { useEffect, useMemo, useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { usePluginStore } from "../../stores/pluginStore";
import type { PluginSettingField, RegisteredPlugin } from "../../plugins/types";
import { useT } from "../../i18n";

type FilterMode = "all" | "enabled" | "builtin" | "external";

export function PluginsManager() {
  const t = useT();
  const {
    plugins,
    loaded,
    loading,
    error,
    pluginsDirectory,
    loadPlugins,
    setPluginEnabled,
    updatePluginConfig,
    installFromFolder,
    uninstallPlugin,
  } = usePluginStore();

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterMode>("all");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded && !loading) {
      void loadPlugins();
    }
  }, [loaded, loading, loadPlugins]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return plugins.filter((p) => {
      if (filter === "enabled" && !p.enabled) return false;
      if (filter === "builtin" && !p.builtin) return false;
      if (filter === "external" && p.builtin) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q)
      );
    });
  }, [plugins, query, filter]);

  const handleToggle = async (plugin: RegisteredPlugin, enabled: boolean) => {
    setBusyId(plugin.id);
    setLocalError(null);
    setNotice(null);
    try {
      await setPluginEnabled(plugin.id, enabled);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleInstallFolder = async () => {
    setLocalError(null);
    setNotice(null);
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: t("settings.plugins.installFolder"),
      });
      if (!selected || Array.isArray(selected)) return;
      await installFromFolder(selected);
      setNotice(t("settings.plugins.installedOk"));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUninstall = async (plugin: RegisteredPlugin) => {
    setBusyId(plugin.id);
    setLocalError(null);
    setNotice(null);
    try {
      await uninstallPlugin(plugin.id);
      setNotice(t("settings.plugins.uninstalledOk", { name: plugin.name }));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("settings.plugins.search")}
          className="min-w-[160px] flex-1 rounded border border-border bg-bg-deep px-2.5 py-1 text-[11px] text-text placeholder:text-text-subtle outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={() => void handleInstallFolder()}
          className="rounded border border-primary/50 bg-primary-soft/40 px-2.5 py-1 text-[11px] font-medium text-primary-text hover:bg-primary-soft"
        >
          {t("settings.plugins.install")}
        </button>
        <button
          type="button"
          disabled={loading}
          onClick={() => void loadPlugins()}
          className="rounded border border-border bg-bg-secondary px-2 py-1 text-[11px] text-text-muted hover:bg-surface hover:text-text disabled:opacity-40"
        >
          {t("settings.plugins.reload")}
        </button>
      </div>

      {/* Filter pills */}
      <div className="flex flex-wrap items-center gap-1">
        {(
          [
            ["all", t("settings.plugins.filter.all")],
            ["enabled", t("settings.plugins.filter.enabled")],
            ["builtin", t("settings.plugins.filter.builtin")],
            ["external", t("settings.plugins.filter.external")],
          ] as [FilterMode, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            className={`rounded px-2 py-0.5 text-[10px] ${
              filter === id
                ? "bg-primary-soft text-text-strong"
                : "text-text-muted hover:bg-surface hover:text-text"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <div className="rounded border border-success/40 bg-success/10 px-2.5 py-1.5 text-[11px] text-branch-current">
          {notice}
        </div>
      )}
      {(error || localError) && (
        <div className="rounded border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[11px] text-danger">
          {localError ?? error}
        </div>
      )}

      {/* Plugin cards */}
      <div className="space-y-2">
        {filtered.length === 0 ? (
          <div className="rounded border border-border bg-bg-secondary px-3 py-4 text-center text-[11px] text-text-subtle">
            {t("settings.plugins.empty")}
          </div>
        ) : (
          filtered.map((plugin) => {
            const isExpanded = expandedId === plugin.id;
            const hasSettings = (plugin.settingsSchema?.length ?? 0) > 0;
            const isBusy = busyId === plugin.id;
            return (
              <div
                key={plugin.id}
                className="gk-card-hover rounded border border-border bg-bg-secondary p-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[12px] font-medium text-text-strong">
                        {plugin.name}
                      </span>
                      <span className="font-mono text-[10px] text-text-subtle">
                        v{plugin.version}
                      </span>
                      <span
                        className={`rounded px-1.5 py-px text-[9px] font-medium ${
                          plugin.builtin
                            ? "bg-primary-soft/60 text-primary-text"
                            : "bg-accent/20 text-accent"
                        }`}
                      >
                        {plugin.builtin
                          ? t("settings.plugins.official")
                          : t("settings.plugins.community")}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-text-muted">
                      {plugin.description}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[9px] text-text-subtle">
                      <span>{plugin.author}</span>
                      {plugin.permissions.length > 0 && <span>·</span>}
                      {plugin.permissions.map((perm) => (
                        <span
                          key={perm}
                          className="rounded border border-border bg-bg px-1 py-px font-mono text-[9px] text-text-muted"
                        >
                          {perm}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <label className="flex cursor-pointer items-center gap-1.5 text-[10px] text-text-muted">
                      <input
                        type="checkbox"
                        disabled={isBusy}
                        checked={plugin.enabled}
                        onChange={(e) => void handleToggle(plugin, e.target.checked)}
                        className="h-3.5 w-3.5 accent-primary"
                      />
                      {plugin.enabled
                        ? t("settings.plugins.active")
                        : t("settings.plugins.inactive")}
                    </label>
                  </div>
                </div>

                {/* Actions row */}
                {(hasSettings || !plugin.builtin) && (
                  <div className="mt-2 flex items-center gap-2 border-t border-border/60 pt-2">
                    {hasSettings && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : plugin.id)}
                        className="rounded border border-border px-2 py-0.5 text-[10px] text-text-muted hover:bg-surface hover:text-text"
                      >
                        {isExpanded
                          ? t("settings.plugins.hideConfig")
                          : t("settings.plugins.configure")}
                      </button>
                    )}
                    {!plugin.builtin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleUninstall(plugin)}
                        className="rounded border border-danger/30 px-2 py-0.5 text-[10px] text-danger hover:bg-danger/10 disabled:opacity-40"
                      >
                        {t("settings.plugins.uninstall")}
                      </button>
                    )}
                  </div>
                )}

                {/* Dynamic settings form */}
                {hasSettings && (
                  <div className="gk-collapse" data-open={isExpanded ? "true" : "false"}>
                    <div>
                      <div className="mt-2.5 space-y-2 rounded border border-border bg-bg p-2.5">
                        {plugin.settingsSchema!.map((field) => (
                          <PluginSettingRow
                            key={field.key}
                            field={field}
                            value={plugin.config[field.key] ?? field.defaultValue}
                            onChange={(val) =>
                              void updatePluginConfig(plugin.id, { [field.key]: val })
                            }
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {pluginsDirectory && (
        <div className="rounded border border-border bg-bg-deep px-2.5 py-2 text-[10px] text-text-muted">
          <div>
            {t("settings.plugins.dirLabel")}:{" "}
            <code className="font-mono text-text">{pluginsDirectory}</code>
          </div>
          <div className="mt-1 text-text-subtle">{t("settings.plugins.dirHint")}</div>
        </div>
      )}
    </div>
  );
}

function PluginSettingRow({
  field,
  value,
  onChange,
}: {
  field: PluginSettingField;
  value: unknown;
  onChange: (next: unknown) => void;
}) {
  const [revealSecret, setRevealSecret] = useState(false);

  if (field.type === "boolean") {
    return (
      <label className="flex cursor-pointer items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] text-text-strong">{field.label}</div>
          {field.hint && <div className="text-[10px] text-text-subtle">{field.hint}</div>}
        </div>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-primary"
        />
      </label>
    );
  }

  if (field.type === "select") {
    return (
      <div>
        <div className="mb-1 text-[11px] text-text-strong">{field.label}</div>
        {field.hint && <div className="mb-1 text-[10px] text-text-subtle">{field.hint}</div>}
        <select
          value={String(value ?? field.defaultValue)}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded border border-border bg-bg-deep px-2 py-1 text-[11px] text-text outline-none focus:border-primary"
        >
          {field.options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    );
  }

  const isSecret = field.type === "password";

  return (
    <div>
      <div className="mb-1 text-[11px] text-text-strong">{field.label}</div>
      {field.hint && <div className="mb-1 text-[10px] text-text-subtle">{field.hint}</div>}
      <div className="flex items-center gap-1.5">
        <input
          type={isSecret && !revealSecret ? "password" : "text"}
          value={String(value ?? "")}
          placeholder={field.placeholder}
          autoComplete="off"
          onChange={(e) => onChange(e.target.value)}
          className="min-w-0 flex-1 rounded border border-border bg-bg-deep px-2 py-1 font-mono text-[11px] text-text placeholder:text-text-subtle outline-none focus:border-primary"
        />
        {isSecret && (
          <button
            type="button"
            onClick={() => setRevealSecret((v) => !v)}
            className="shrink-0 rounded border border-border bg-bg-secondary px-2 py-1 text-[10px] text-text-muted hover:bg-surface hover:text-text"
          >
            {revealSecret ? "Ocultar" : "Mostrar"}
          </button>
        )}
      </div>
    </div>
  );
}
