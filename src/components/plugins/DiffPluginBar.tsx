import { useEffect, useMemo, useState } from "react";
import * as api from "../../lib/api";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_DIFF_GUARD, PLUGIN_DIFF_TOOLS } from "../../plugins/builtin";
import { computeDiffStats, scanDiffFindings } from "../../plugins/helpers";
import { useAiRequestConfig } from "./AiCommitButton";

export function DiffPluginBar({
  filePath,
  diffText,
  searchQuery,
  onSearchChange,
}: {
  filePath: string;
  diffText: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}) {
  const guardPlugin = usePluginStore((s) => s.plugins.find((p) => p.id === PLUGIN_DIFF_GUARD));
  const toolsPlugin = usePluginStore((s) => s.plugins.find((p) => p.id === PLUGIN_DIFF_TOOLS));
  const ai = useAiRequestConfig();

  const [copied, setCopied] = useState(false);
  const [showFindings, setShowFindings] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiReview, setAiReview] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setAiReview(null);
    setAiError(null);
    setShowFindings(false);
  }, [filePath, diffText]);

  const stats = useMemo(
    () => (toolsPlugin?.enabled ? computeDiffStats(diffText) : null),
    [toolsPlugin?.enabled, diffText],
  );

  const findings = useMemo(() => {
    if (!guardPlugin?.enabled) return [];
    const c = guardPlugin.config;
    return scanDiffFindings(diffText, {
      checkSecrets: Boolean(c.checkSecrets ?? true),
      checkDebug: Boolean(c.checkDebug ?? true),
      checkTodos: Boolean(c.checkTodos ?? true),
    });
  }, [guardPlugin?.enabled, guardPlugin?.config, diffText]);

  const secretCount = findings.filter((f) => f.kind === "secret").length;
  const debugCount = findings.filter((f) => f.kind === "debug").length;
  const todoCount = findings.filter((f) => f.kind === "todo").length;

  const matchCount = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !toolsPlugin?.enabled) return 0;
    return diffText.split(/\r?\n/).filter((line) => line.toLowerCase().includes(q)).length;
  }, [diffText, searchQuery, toolsPlugin?.enabled]);

  if (!guardPlugin?.enabled && !toolsPlugin?.enabled && !ai.enabled) {
    return null;
  }

  const copyPatch = async () => {
    try {
      await navigator.clipboard.writeText(diffText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore clipboard error */
    }
  };

  const runAiDiffReview = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await api.aiAnalyzeDiff(filePath, diffText, ai.config);
      setAiReview(res);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : String(err));
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2 rounded border border-border bg-bg-secondary px-2.5 py-1.5 text-[11px]">
        {stats && (
          <div className="flex items-center gap-2 font-mono text-[10px]">
            <span className="text-branch-current">+{stats.additions}</span>
            <span className="text-danger">-{stats.deletions}</span>
            <span className="text-text-subtle">
              {stats.hunks} {stats.hunks === 1 ? "hunk" : "hunks"}
            </span>
          </div>
        )}

        {toolsPlugin?.enabled && (
          <div className="flex items-center gap-1.5">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Buscar no diff…"
              className="w-36 rounded border border-border bg-bg-deep px-2 py-0.5 text-[10px] text-text placeholder:text-text-subtle outline-none focus:border-primary"
            />
            {searchQuery.trim().length > 0 && (
              <span className="text-[10px] text-text-muted">{matchCount} linhas</span>
            )}
            <button
              type="button"
              onClick={() => void copyPatch()}
              className="rounded border border-border bg-bg px-2 py-0.5 text-[10px] text-text-muted hover:bg-surface hover:text-text"
            >
              {copied ? "Patch copiado ✓" : "Copiar patch"}
            </button>
          </div>
        )}

        {guardPlugin?.enabled && findings.length > 0 && (
          <button
            type="button"
            onClick={() => setShowFindings((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-medium ${
              secretCount > 0
                ? "border-danger/60 bg-danger/15 text-danger"
                : "border-warning/60 bg-warning/15 text-warning"
            }`}
          >
            <span>⚠</span>
            {secretCount > 0 && <span>{secretCount} segredo(s)</span>}
            {debugCount > 0 && <span>{debugCount} debug</span>}
            {todoCount > 0 && <span>{todoCount} TODO</span>}
            <span className="opacity-70">{showFindings ? "▾" : "▸"}</span>
          </button>
        )}

        {ai.enabled && (
          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void runAiDiffReview()}
            className="ml-auto inline-flex items-center gap-1 rounded border border-accent/50 bg-accent/15 px-2 py-0.5 text-[10px] font-medium text-accent hover:bg-accent/25 disabled:opacity-40"
          >
            <span aria-hidden>✦</span>
            {aiLoading ? "Analisando diff…" : "Explicar diff (IA)"}
          </button>
        )}
      </div>

      {showFindings && findings.length > 0 && (
        <div className="gk-fade-slide rounded border border-warning/40 bg-bg-secondary p-2 text-[10px]">
          <div className="mb-1 font-medium text-text-strong">
            Diff Guard — alertas nas linhas adicionadas (+)
          </div>
          <ul className="max-h-32 space-y-1 overflow-auto">
            {findings.map((f, idx) => (
              <li key={idx} className="flex items-center gap-2 font-mono">
                <span
                  className={`shrink-0 rounded px-1 py-px text-[9px] uppercase ${
                    f.kind === "secret"
                      ? "bg-danger/20 text-danger"
                      : f.kind === "debug"
                        ? "bg-warning/20 text-warning"
                        : "bg-primary-soft text-primary-text"
                  }`}
                >
                  {f.label}
                </span>
                <span className="truncate text-text-muted">{f.snippet}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {aiError && (
        <div className="rounded border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[11px] text-danger">
          {aiError}
        </div>
      )}

      {aiReview && (
        <div className="gk-fade-slide rounded border border-accent/35 bg-bg-secondary p-2.5 text-[11px] leading-relaxed text-text">
          <div className="mb-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wide text-accent">
            <span>Revisão IA · {ai.config.model}</span>
            <button
              type="button"
              onClick={() => setAiReview(null)}
              className="text-text-subtle hover:text-text"
            >
              ✕
            </button>
          </div>
          <div className="whitespace-pre-wrap break-words">{aiReview}</div>
        </div>
      )}
    </div>
  );
}
