import { useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../../stores/appStore";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_REMOTE_HUB } from "../../plugins/builtin";
import { parseRemoteHost, type RemoteHostInfo } from "../../plugins/helpers";

export function usePrimaryRemoteHost(): RemoteHostInfo | null {
  const enabled = usePluginStore((s) =>
    Boolean(s.plugins.find((p) => p.id === PLUGIN_REMOTE_HUB)?.enabled),
  );
  const remotes = useAppStore((s) => s.remotes);

  return useMemo(() => {
    if (!enabled) return null;
    const origin = remotes.find((r) => r.name === "origin") ?? remotes[0];
    return parseRemoteHost(origin?.fetchUrl ?? origin?.pushUrl);
  }, [enabled, remotes]);
}

export function RemoteCommitLinks({ commitHash }: { commitHash: string }) {
  const host = usePrimaryRemoteHost();
  const [copied, setCopied] = useState(false);

  if (!host) return null;

  const url = host.commitUrl(commitHash);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        onClick={() => void openUrl(url)}
        title={url}
        className="flex-1 rounded border border-border bg-bg px-2 py-1 text-[10px] text-primary hover:bg-surface"
      >
        Abrir no {host.label} ↗
      </button>
      <button
        type="button"
        onClick={() => void copyLink()}
        className="rounded border border-border bg-bg px-2 py-1 text-[10px] text-text-muted hover:bg-surface hover:text-text"
      >
        {copied ? "Copiado ✓" : "Copiar link"}
      </button>
    </div>
  );
}
