import { useEffect, useState } from "react";
import * as api from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { useAiRequestConfig } from "./AiCommitButton";

export function AiCommitAnalysis({ commitHash }: { commitHash: string }) {
  const activeRepoId = useAppStore((s) => s.activeRepoId);
  const { enabled, config } = useAiRequestConfig();
  const [loading, setLoading] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAnalysis(null);
    setError(null);
  }, [commitHash]);

  if (!enabled) return null;

  const run = async () => {
    if (!activeRepoId) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.aiAnalyzeCommit(activeRepoId, commitHash, config);
      setAnalysis(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <button
        type="button"
        disabled={loading}
        onClick={() => void run()}
        className="flex w-full items-center justify-center gap-1 rounded border border-accent/50 bg-accent/15 px-2 py-1 text-[10px] font-medium text-accent hover:bg-accent/25 disabled:opacity-40"
      >
        <span aria-hidden>✦</span>
        {loading ? "Analisando commit…" : analysis ? "Reanalisar com IA" : "Analisar commit com IA"}
      </button>

      {error && (
        <div className="rounded border border-danger/40 bg-danger/10 px-2 py-1.5 text-[10px] leading-snug text-danger">
          {error}
        </div>
      )}

      {analysis && (
        <div className="gk-fade-slide rounded border border-accent/30 bg-bg p-2 text-[10px] leading-relaxed text-text">
          <div className="mb-1 flex items-center justify-between text-[9px] font-medium uppercase tracking-wide text-accent">
            <span>Análise IA ({config.model})</span>
            <button
              type="button"
              onClick={() => setAnalysis(null)}
              className="text-text-subtle hover:text-text"
            >
              ✕
            </button>
          </div>
          <div className="whitespace-pre-wrap break-words">{analysis}</div>
        </div>
      )}
    </div>
  );
}
