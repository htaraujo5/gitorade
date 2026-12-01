import { useCallback, useEffect, useState } from "react";
import * as api from "../../lib/api";
import type { GitHookEntry } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";

const DEFAULT_TEMPLATES: Record<string, string> = {
  "pre-commit": "#!/bin/sh\n# Executado antes de criar o commit\nnpm run lint\n",
  "commit-msg":
    "#!/bin/sh\n# Valida a mensagem do commit ($1 contém o caminho do arquivo da mensagem)\nexit 0\n",
  "pre-push": "#!/bin/sh\n# Executado antes de enviar commits para o remote\nnpm test\n",
};

export function GitHooksPanel() {
  const activeRepoId = useAppStore((s) => s.activeRepoId);
  const setWorkspaceTab = useAppStore((s) => s.setWorkspaceTab);

  const [hooks, setHooks] = useState<GitHookEntry[]>([]);
  const [selectedName, setSelectedName] = useState<string>("pre-commit");
  const [draft, setDraft] = useState("");
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (preferHook?: string) => {
      if (!activeRepoId) return;
      setLoading(true);
      setError(null);
      try {
        const list = await api.listGitHooks(activeRepoId);
        setHooks(list);
        const current = list.find((h) => h.name === (preferHook ?? "pre-commit")) ?? list[0];
        if (current) {
          setSelectedName(current.name);
          setDraft(
            current.exists ? current.content : (DEFAULT_TEMPLATES[current.name] ?? "#!/bin/sh\n"),
          );
          setDraftEnabled(current.exists ? current.enabled : true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoading(false);
      }
    },
    [activeRepoId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const selectHook = (entry: GitHookEntry) => {
    setSelectedName(entry.name);
    setDraft(entry.exists ? entry.content : (DEFAULT_TEMPLATES[entry.name] ?? "#!/bin/sh\n"));
    setDraftEnabled(entry.exists ? entry.enabled : true);
    setNotice(null);
    setError(null);
  };

  const handleSave = async () => {
    if (!activeRepoId) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await api.saveGitHook(activeRepoId, selectedName, draft, draftEnabled);
      await load(selectedName);
      setNotice(`Hook ${selectedName} salvo (${draftEnabled ? "ativo" : "desativado"}).`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!activeRepoId) return;
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      await api.deleteGitHook(activeRepoId, selectedName);
      await load(selectedName);
      setNotice(`Hook ${selectedName} removido.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const selected = hooks.find((h) => h.name === selectedName);

  return (
    <div className="gk-fade-slide flex min-h-0 flex-1 flex-col bg-bg">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-bg-secondary px-3 py-1.5 text-[11px]">
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => setWorkspaceTab("graph")}
          >
            ← Graph
          </button>
          <span className="font-medium text-text-strong">Git Hooks Manager</span>
          <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[9px] text-accent">Plugin</span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded border border-border px-2 py-0.5 text-[10px] text-text-muted hover:bg-surface hover:text-text"
        >
          Recarregar
        </button>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <aside className="w-48 shrink-0 overflow-auto border-r border-border bg-bg-secondary p-1.5">
          {hooks.map((h) => (
            <button
              key={h.name}
              type="button"
              onClick={() => selectHook(h)}
              className={`mb-0.5 flex w-full items-center justify-between gap-1 rounded px-2 py-1.5 text-left font-mono text-[11px] ${
                h.name === selectedName
                  ? "bg-primary-soft text-text-strong"
                  : "text-text-muted hover:bg-surface hover:text-text"
              }`}
            >
              <span className="truncate">{h.name}</span>
              {h.exists ? (
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    h.enabled ? "bg-branch-current" : "bg-warning"
                  }`}
                  title={h.enabled ? "Ativo" : "Desativado"}
                />
              ) : (
                <span className="text-[9px] text-text-subtle">—</span>
              )}
            </button>
          ))}
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-mono text-[12px] font-medium text-text-strong">
                .git/hooks/{selectedName}
              </div>
              <div className="text-[10px] text-text-subtle">
                {selected?.exists
                  ? selected.enabled
                    ? "Hook ativo e executável."
                    : "Hook salvo como .disabled (inativo)."
                  : "Hook ainda não criado neste repositório."}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex cursor-pointer items-center gap-1.5 text-[11px] text-text">
                <input
                  type="checkbox"
                  checked={draftEnabled}
                  onChange={(e) => setDraftEnabled(e.target.checked)}
                  className="h-3.5 w-3.5 accent-primary"
                />
                Ativo
              </label>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="rounded bg-success px-2.5 py-1 text-[11px] font-medium text-white hover:bg-success-hover disabled:opacity-40"
              >
                Salvar hook
              </button>
              {selected?.exists && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleDelete()}
                  className="rounded border border-danger/40 px-2 py-1 text-[11px] text-danger hover:bg-danger/10 disabled:opacity-40"
                >
                  Remover
                </button>
              )}
            </div>
          </div>

          {notice && (
            <div className="rounded border border-success/40 bg-success/10 px-2.5 py-1.5 text-[11px] text-branch-current">
              {notice}
            </div>
          )}
          {error && (
            <div className="rounded border border-danger/40 bg-danger/10 px-2.5 py-1.5 text-[11px] text-danger">
              {error}
            </div>
          )}

          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            className="min-h-0 flex-1 resize-none rounded border border-border bg-code-bg p-2.5 font-mono text-[12px] leading-relaxed text-text-strong outline-none focus:border-primary"
          />
        </div>
      </div>
    </div>
  );
}
