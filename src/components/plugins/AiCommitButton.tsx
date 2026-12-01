import { useState } from "react";
import * as api from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { usePrefsStore } from "../../stores/prefsStore";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_AI_ASSISTANT, PLUGIN_CONVENTIONAL_COMMITS } from "../../plugins/builtin";

export function useAiRequestConfig(): { enabled: boolean; config: api.AiRequestConfig } {
  const aiPlugin = usePluginStore((s) => s.plugins.find((p) => p.id === PLUGIN_AI_ASSISTANT));
  const convEnabled = usePluginStore((s) =>
    Boolean(s.plugins.find((p) => p.id === PLUGIN_CONVENTIONAL_COMMITS)?.enabled),
  );
  const language = usePrefsStore((s) => s.language);

  const cfg = aiPlugin?.config ?? {};
  return {
    enabled: Boolean(aiPlugin?.enabled),
    config: {
      provider: typeof cfg.provider === "string" ? cfg.provider : "ollama",
      apiKey: typeof cfg.apiKey === "string" ? cfg.apiKey : "",
      model: typeof cfg.model === "string" ? cfg.model : "llama3.2",
      baseUrl: typeof cfg.baseUrl === "string" ? cfg.baseUrl : "",
      language,
      conventionalCommits: convEnabled,
    },
  };
}

export function AiCommitButton({
  hasStaged,
  disabled,
  onApply,
}: {
  hasStaged: boolean;
  disabled?: boolean;
  onApply: (summary: string, description: string) => void;
}) {
  const activeRepoId = useAppStore((s) => s.activeRepoId);
  const openPluginsTab = useAppStore((s) => s.openPluginsTab);
  const { enabled, config } = useAiRequestConfig();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!enabled) return null;

  const handleGenerate = async () => {
    if (!activeRepoId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.aiGenerateCommitMessage(activeRepoId, config);
      onApply(res.summary, res.description);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-1.5">
        <button
          type="button"
          disabled={disabled || loading || !hasStaged}
          onClick={() => void handleGenerate()}
          title={`Gerar mensagem de commit via ${config.provider} (${config.model})`}
          className="inline-flex items-center gap-1 rounded border border-accent/50 bg-accent/15 px-2 py-0.5 text-[10px] font-medium text-accent hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span aria-hidden>✦</span>
          {loading ? "Gerando com IA…" : "Gerar mensagem com IA"}
        </button>
        <button
          type="button"
          onClick={() => openPluginsTab()}
          className="text-[9px] text-text-subtle hover:text-text-muted hover:underline"
        >
          {config.provider} · {config.model}
        </button>
      </div>
      {error && (
        <div className="rounded border border-danger/40 bg-danger/10 px-2 py-1 text-[10px] leading-snug text-danger">
          {error}
        </div>
      )}
    </div>
  );
}
