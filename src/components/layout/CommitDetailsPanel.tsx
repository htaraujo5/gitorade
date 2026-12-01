import { useAppStore } from "../../stores/appStore";
import { requireDangerousConfirm } from "../../lib/dangerousConfirm";
import { dateLocale, useLocale, useT } from "../../i18n";
import { UserAvatar } from "../UserAvatar";
import { AutolinkedText } from "../plugins/AutolinkedText";
import { AiCommitAnalysis } from "../plugins/AiCommitAnalysis";
import { RemoteCommitLinks } from "../plugins/RemoteHubActions";

export function CommitDetailsPanel() {
  const t = useT();
  const locale = useLocale();
  const {
    graph,
    filteredCommits,
    selectedCommitHash,
    selectedCommitFile,
    commitFiles,
    selectCommit,
    selectCommitFile,
    cherryPick,
    busy,
    profiles,
  } = useAppStore();

  const commits = filteredCommits ?? graph?.commits ?? [];
  const selected = commits.find((c) => c.hash === selectedCommitHash);

  if (!selected) {
    return (
      <aside className="flex w-[280px] shrink-0 flex-col border-l border-border bg-bg-secondary p-2.5 text-[10px] text-text-subtle">
        {t("details.select")}
      </aside>
    );
  }

  const parent = selected.parents[0]?.slice(0, 7);
  const authorAvatar = profiles.find(
    (p) => p.email.trim().toLowerCase() === (selected.authorEmail ?? "").trim().toLowerCase(),
  )?.avatarData;

  const modified = commitFiles.filter((f) => {
    const s = f.status.toLowerCase();
    return !s.startsWith("a") && !s.startsWith("d") && !s.includes("add") && !s.includes("del");
  }).length;
  const added = commitFiles.filter((f) => {
    const s = f.status.toLowerCase();
    return s.startsWith("a") || s.includes("add") || s.includes("new");
  }).length;
  const deleted = commitFiles.filter((f) => {
    const s = f.status.toLowerCase();
    return s.startsWith("d") || s.includes("del");
  }).length;

  return (
    <aside className="flex w-[280px] shrink-0 flex-col border-l border-border bg-bg-secondary">
      <div className="flex items-center justify-between border-b border-border px-2 py-1">
        <div className="font-mono text-[9px] text-text-subtle">commit: {selected.shortHash}</div>
        <button
          type="button"
          className="text-[9px] text-primary hover:underline"
          onClick={() => void selectCommit(null)}
        >
          {t("details.backWip")}
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-auto p-2">
        <div className="rounded border border-border bg-bg px-1.5 py-1.5 text-[11px] leading-snug text-text-strong">
          <AutolinkedText text={selected.subject} />
        </div>

        <AiCommitAnalysis commitHash={selected.hash} />

        <RemoteCommitLinks commitHash={selected.hash} />

        <div className="flex items-start gap-2.5">
          <UserAvatar
            name={selected.authorName}
            email={selected.authorEmail}
            src={authorAvatar}
            size={36}
            rounded="md"
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-[12px] font-medium text-text-strong">
              {selected.authorName}
            </div>
            {selected.authorEmail && (
              <div className="truncate text-[10px] text-text-muted" title={selected.authorEmail}>
                {selected.authorEmail}
              </div>
            )}
            <div className="text-[9px] text-text-subtle">
              {new Date(selected.authoredAt).toLocaleString(dateLocale(locale))}
            </div>
            {parent && (
              <div className="font-mono text-[9px] text-text-subtle">parent: {parent}</div>
            )}
          </div>
        </div>

        {selected.refs.length > 0 && (
          <div className="flex flex-wrap gap-0.5">
            {selected.refs.map((r) => (
              <span
                key={r}
                className="rounded bg-success/20 px-1 py-px text-[8px] leading-tight text-branch-current"
              >
                {r.replace(/^refs\/(heads|remotes|tags)\//, "")}
              </span>
            ))}
          </div>
        )}

        <div>
          <div className="mb-0.5 flex items-center justify-between gap-1">
            <span className="text-[8px] font-bold uppercase tracking-wide text-text-subtle">
              Files changed
            </span>
            <span className="text-[9px] text-text-subtle">
              {modified > 0 && <span className="text-warning">{modified} mod </span>}
              {added > 0 && <span className="text-branch-current">{added} add </span>}
              {deleted > 0 && <span className="text-danger">{deleted} del</span>}
              {commitFiles.length === 0 && "0"}
            </span>
          </div>
          <ul className="max-h-[50vh] overflow-auto rounded border border-border">
            {commitFiles.map((f) => {
              const active = f.path === selectedCommitFile;
              const name = f.path.split(/[/\\]/).pop() ?? f.path;
              const dir = f.path.slice(0, Math.max(0, f.path.length - name.length - 1));
              return (
                <li key={f.path} className="border-b border-border/40 last:border-0">
                  <button
                    type="button"
                    title={f.path}
                    onClick={() => void selectCommitFile(f.path)}
                    className={`flex w-full items-center gap-1 px-1.5 py-0.5 text-left font-mono text-[10px] leading-tight ${
                      active ? "bg-primary-soft text-text-strong" : "text-text hover:bg-surface"
                    }`}
                  >
                    <StatusLetter status={f.status} />
                    <span className="min-w-0 flex-1 truncate">
                      {dir ? (
                        <>
                          <span className="text-text-subtle">{dir}/</span>
                          {name}
                        </>
                      ) : (
                        name
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      <div className="border-t border-border p-2">
        <button
          type="button"
          disabled={busy}
          className="w-full rounded border border-border py-1 text-[10px] text-text hover:bg-surface disabled:opacity-40"
          onClick={async () => {
            if (
              await requireDangerousConfirm(`Aplicar ${selected.shortHash} na branch atual?`, {
                title: "Cherry-pick",
                confirmLabel: "Cherry-pick",
              })
            ) {
              void cherryPick(selected.hash);
            }
          }}
        >
          Cherry-pick
        </button>
      </div>
    </aside>
  );
}

function StatusLetter({ status }: { status: string }) {
  const s = status.toLowerCase();
  if (s.startsWith("a") || s.includes("add") || s.includes("new")) {
    return (
      <span className="w-2.5 shrink-0 text-center text-[10px] font-bold text-branch-current">
        +
      </span>
    );
  }
  if (s.startsWith("d") || s.includes("del")) {
    return (
      <span className="w-2.5 shrink-0 text-center text-[10px] font-bold text-danger">âˆ’</span>
    );
  }
  return <span className="w-2.5 shrink-0 text-center text-[10px] font-bold text-warning">/</span>;
}
