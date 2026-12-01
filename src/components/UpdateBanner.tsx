import { useUpdateStore } from "../stores/updateStore";

/** Corner notice shown when a background check finds a new version. */
export function UpdateBanner() {
  const { info, bannerOpen, modalOpen, update, openDetails, dismissBanner } = useUpdateStore();

  if (!bannerOpen || modalOpen || !info?.available) return null;

  const snap = info.managedBy === "snap";
  const primary = snap ? "Abrir App Center" : info.assetName ? "Atualizar agora" : "Ver detalhes";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 z-[110] w-[320px] rounded-lg border border-border-strong bg-bg-secondary shadow-2xl shadow-black/50"
    >
      <div className="flex items-start gap-3 px-3.5 pt-3">
        <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-accent/20 text-[12px] font-bold text-accent">
          ↑
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium text-text-strong">
            Gitorade {info.latestVersion} disponível
          </p>
          <p className="mt-0.5 text-[11px] leading-snug text-text-muted">
            {snap
              ? `Você está na ${info.currentVersion}. Atualize pelo App Center do Ubuntu.`
              : `Você está na ${info.currentVersion}.`}
          </p>
        </div>
        <button
          type="button"
          className="rounded px-1.5 text-[16px] leading-none text-text-subtle hover:bg-surface hover:text-text-strong"
          onClick={dismissBanner}
          aria-label="Fechar"
        >
          ×
        </button>
      </div>
      <div className="flex justify-end gap-2 px-3.5 py-2.5">
        {(snap || info.assetName) && (
          <button
            type="button"
            className="h-7 rounded border border-border px-2.5 text-[11px] text-text hover:bg-surface"
            onClick={openDetails}
          >
            Novidades
          </button>
        )}
        <button
          type="button"
          className="h-7 rounded border border-accent bg-accent/15 px-3 text-[11px] font-medium text-text-strong hover:bg-accent/25"
          onClick={() => void update()}
        >
          {primary}
        </button>
      </div>
    </div>
  );
}
