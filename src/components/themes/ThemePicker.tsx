import { useRef, useState } from "react";
import { usePrefsStore } from "../../stores/prefsStore";
import { parseThemeJson, resolveTheme, SYSTEM_THEME_ID } from "../../themes/engine";
import { useAllThemes } from "../../themes/useActiveTheme";
import type { ThemeDefinition } from "../../themes/schema";
import { useT } from "../../i18n";

export function ThemePicker() {
  const t = useT();
  const themeId = usePrefsStore((s) => s.themeId);
  const systemDarkThemeId = usePrefsStore((s) => s.systemDarkThemeId);
  const systemLightThemeId = usePrefsStore((s) => s.systemLightThemeId);
  const customThemes = usePrefsStore((s) => s.customThemes);
  const setPref = usePrefsStore((s) => s.setPref);

  const allThemes = useAllThemes();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const darkThemes = allThemes.filter((th) => th.appearance === "dark");
  const lightThemes = allThemes.filter((th) => th.appearance === "light");
  const isSystem = themeId === SYSTEM_THEME_ID;

  const handleImportFile = async (file: File) => {
    try {
      const raw = await file.text();
      const parsed = parseThemeJson(raw);
      const next = [...customThemes.filter((c) => c.id !== parsed.id), parsed];
      setPref("customThemes", next);
      setPref("themeId", parsed.id);
      setFeedback({ kind: "ok", text: t("settings.theme.imported", { name: parsed.name }) });
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : t("settings.theme.importError"),
      });
    }
  };

  const handleExportCurrent = () => {
    const current = resolveTheme(themeId, systemDarkThemeId, systemLightThemeId);
    const exportable = {
      id: current.id,
      name: current.name,
      description: current.description,
      author: current.author,
      appearance: current.appearance,
      tokens: current.tokens,
      terminal: current.terminal,
    };
    const blob = new Blob([JSON.stringify(exportable, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${current.id}.gitorade-theme.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRemoveCustom = (id: string) => {
    const next = customThemes.filter((c) => c.id !== id);
    setPref("customThemes", next);
    if (themeId === id) setPref("themeId", "gitorade-dark");
  };

  return (
    <div className="space-y-3">
      <div className="rounded border border-border bg-bg-secondary px-2.5 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-medium text-text-strong">
              {t("settings.theme.title")}
            </div>
            <div className="text-[10px] text-text-subtle">{t("settings.theme.desc")}</div>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void handleImportFile(file);
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="rounded border border-border bg-bg-deep px-2 py-1 text-[10px] text-text hover:bg-surface"
            >
              {t("settings.theme.import")}
            </button>
            <button
              type="button"
              onClick={handleExportCurrent}
              className="rounded border border-border bg-bg-deep px-2 py-1 text-[10px] text-text hover:bg-surface"
            >
              {t("settings.theme.export")}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-2 rounded border px-2 py-1 text-[10px] ${
              feedback.kind === "ok"
                ? "border-success/40 bg-success/10 text-branch-current"
                : "border-danger/40 bg-danger/10 text-danger"
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* System auto option */}
        <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-2 rounded border border-border bg-bg px-2.5 py-1.5">
          <div>
            <div className="text-[11px] text-text-strong">{t("settings.theme.followSystem")}</div>
            <div className="text-[10px] text-text-subtle">
              {t("settings.theme.followSystemHint")}
            </div>
          </div>
          <input
            type="checkbox"
            className="h-3.5 w-3.5 shrink-0 accent-primary"
            checked={isSystem}
            onChange={(e) =>
              setPref("themeId", e.target.checked ? SYSTEM_THEME_ID : systemDarkThemeId)
            }
          />
        </label>

        {isSystem && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <div className="rounded border border-border bg-bg px-2 py-1.5">
              <div className="mb-1 text-[10px] text-text-muted">
                {t("settings.theme.systemDark")}
              </div>
              <select
                className="w-full rounded border border-border bg-bg-deep px-1.5 py-1 text-[10px] text-text outline-none focus:border-primary"
                value={systemDarkThemeId}
                onChange={(e) => setPref("systemDarkThemeId", e.target.value)}
              >
                {darkThemes.map((th) => (
                  <option key={th.id} value={th.id}>
                    {th.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="rounded border border-border bg-bg px-2 py-1.5">
              <div className="mb-1 text-[10px] text-text-muted">
                {t("settings.theme.systemLight")}
              </div>
              <select
                className="w-full rounded border border-border bg-bg-deep px-1.5 py-1 text-[10px] text-text outline-none focus:border-primary"
                value={systemLightThemeId}
                onChange={(e) => setPref("systemLightThemeId", e.target.value)}
              >
                {lightThemes.map((th) => (
                  <option key={th.id} value={th.id}>
                    {th.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Theme cards grid */}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {allThemes.map((th) => (
            <ThemeCard
              key={th.id}
              theme={th}
              selected={!isSystem && themeId === th.id}
              onSelect={() => setPref("themeId", th.id)}
              onRemove={th.source === "custom" ? () => handleRemoveCustom(th.id) : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ThemeCard({
  theme,
  selected,
  onSelect,
  onRemove,
}: {
  theme: ThemeDefinition;
  selected: boolean;
  onSelect: () => void;
  onRemove?: () => void;
}) {
  const t = useT();
  const c = theme.tokens;

  return (
    <div
      className={`group relative flex flex-col rounded border p-1.5 transition ${
        selected
          ? "border-primary bg-primary-soft/30 ring-1 ring-primary"
          : "border-border bg-bg hover:border-border-strong"
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex flex-1 flex-col text-left focus:outline-none"
      >
        {/* Mini UI Preview */}
        <div
          className="mb-1.5 flex h-14 w-full overflow-hidden rounded border"
          style={{ backgroundColor: c.bg, borderColor: c.border }}
        >
          {/* Mini sidebar */}
          <div
            className="flex w-7 shrink-0 flex-col gap-1 border-r p-1"
            style={{ backgroundColor: c.bgSecondary, borderColor: c.border }}
          >
            <div className="h-1.5 w-full rounded-sm" style={{ backgroundColor: c.primary }} />
            <div className="h-1 w-4 rounded-sm" style={{ backgroundColor: c.textMuted }} />
            <div className="h-1 w-3 rounded-sm" style={{ backgroundColor: c.textSubtle }} />
          </div>
          {/* Mini workspace */}
          <div className="flex flex-1 flex-col justify-between p-1.5">
            <div className="flex items-center gap-1">
              <span
                className="h-1.5 w-8 rounded-sm"
                style={{ backgroundColor: c.textStrong }}
              />
              <span
                className="ml-auto h-2 w-4 rounded-sm"
                style={{ backgroundColor: c.accent }}
              />
            </div>
            <div
              className="flex items-center gap-1 rounded px-1 py-0.5"
              style={{ backgroundColor: c.surface }}
            >
              {c.graphLanes.slice(0, 5).map((lane, i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: lane }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between gap-1">
          <span className="truncate text-[11px] font-medium text-text-strong">{theme.name}</span>
          {selected && <span className="text-[10px] font-semibold text-primary">✓</span>}
        </div>
        <div className="mt-0.5 flex items-center gap-1 text-[9px] text-text-subtle">
          <span>
            {theme.appearance === "light"
              ? t("settings.theme.light")
              : t("settings.theme.dark")}
          </span>
          {theme.source === "custom" && (
            <span className="rounded bg-surface px-1 text-text-muted">JSON</span>
          )}
          {theme.source === "plugin" && (
            <span className="rounded bg-accent/20 px-1 text-accent">Plugin</span>
          )}
        </div>
      </button>

      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          title={t("common.delete")}
          className="absolute right-1 top-1 hidden rounded bg-bg-deep/90 px-1 text-[9px] text-danger hover:bg-danger hover:text-white group-hover:block"
        >
          ✕
        </button>
      )}
    </div>
  );
}
