import { useCallback, useEffect, useState } from "react";
import * as api from "../../lib/api";
import type { RepoInsights } from "../../lib/api";
import { useAppStore } from "../../stores/appStore";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_REPO_INSIGHTS } from "../../plugins/builtin";

const WEEKDAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function RepoInsightsPanel() {
  const activeRepoId = useAppStore((s) => s.activeRepoId);
  const branches = useAppStore((s) => s.branches);
  const tags = useAppStore((s) => s.tags);
  const setWorkspaceTab = useAppStore((s) => s.setWorkspaceTab);

  const sampleLimit = usePluginStore((s) => {
    const raw = s.plugins.find((p) => p.id === PLUGIN_REPO_INSIGHTS)?.config.commitSampleLimit;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 50 ? parsed : 500;
  });

  const [data, setData] = useState<RepoInsights | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!activeRepoId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.getRepoInsights(activeRepoId, sampleLimit);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [activeRepoId, sampleLimit]);

  useEffect(() => {
    void load();
  }, [load]);

  const maxContrib = Math.max(1, ...(data?.contributors.map((c) => c.commits) ?? [1]));
  const maxWeekday = Math.max(1, ...(data?.weekdayCounts ?? [1]));
  const maxHour = Math.max(1, ...(data?.hourCounts ?? [1]));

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
          <span className="font-medium text-text-strong">Repository Insights</span>
          <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[9px] text-accent">Plugin</span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="rounded border border-border px-2 py-0.5 text-[10px] text-text-muted hover:bg-surface hover:text-text disabled:opacity-40"
        >
          {loading ? "Carregando…" : "Atualizar"}
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-auto p-4">
        <div className="mx-auto max-w-3xl space-y-4">
          {error && (
            <div className="rounded border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] text-danger">
              {error}
            </div>
          )}

          {/* Summary KPI cards */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <KpiCard
              label={`Commits (amostra ${sampleLimit})`}
              value={String(data?.totalCommits ?? 0)}
            />
            <KpiCard label="Contribuidores" value={String(data?.contributors.length ?? 0)} />
            <KpiCard
              label="Branches locais"
              value={String(branches.filter((b) => !b.isRemote).length)}
            />
            <KpiCard label="Tags" value={String(tags.length)} />
          </div>

          {/* Contributors */}
          <div className="rounded border border-border bg-bg-secondary p-3">
            <div className="mb-2 text-[11px] font-medium text-text-strong">Top contribuidores</div>
            {!data || data.contributors.length === 0 ? (
              <p className="text-[11px] text-text-subtle">Nenhum commit encontrado.</p>
            ) : (
              <div className="space-y-2">
                {data.contributors.map((c) => {
                  const pct = Math.max(4, Math.round((c.commits / maxContrib) * 100));
                  return (
                    <div key={`${c.name}-${c.email}`} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate text-text-strong">
                          {c.name}{" "}
                          {c.email && <span className="text-text-subtle">({c.email})</span>}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-text-muted">
                          {c.commits}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded bg-bg-deep">
                        <div className="h-full rounded bg-primary" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Activity by weekday + hour */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded border border-border bg-bg-secondary p-3">
              <div className="mb-2 text-[11px] font-medium text-text-strong">
                Atividade por dia da semana
              </div>
              <div className="flex h-28 items-end gap-2 pt-2">
                {(data?.weekdayCounts ?? [0, 0, 0, 0, 0, 0, 0]).map((count, idx) => {
                  const h = Math.max(6, Math.round((count / maxWeekday) * 100));
                  return (
                    <div key={idx} className="flex flex-1 flex-col items-center gap-1">
                      <span className="font-mono text-[9px] text-text-subtle">{count}</span>
                      <div className="flex h-16 w-full items-end">
                        <div
                          className="w-full rounded-t bg-accent/80"
                          style={{ height: `${h}%` }}
                        />
                      </div>
                      <span className="text-[9px] text-text-muted">{WEEKDAYS[idx]}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded border border-border bg-bg-secondary p-3">
              <div className="mb-2 text-[11px] font-medium text-text-strong">
                Atividade por horário (0h–23h)
              </div>
              <div className="flex h-28 items-end gap-0.5 pt-2">
                {(data?.hourCounts ?? Array(24).fill(0)).map((count, hr) => {
                  const h = Math.max(4, Math.round((count / maxHour) * 100));
                  return (
                    <div
                      key={hr}
                      title={`${hr}h: ${count} commits`}
                      className="flex flex-1 flex-col items-center gap-1"
                    >
                      <div className="flex h-20 w-full items-end">
                        <div
                          className="w-full rounded-t bg-branch-current/80"
                          style={{ height: `${h}%` }}
                        />
                      </div>
                      <span className="text-[8px] text-text-subtle">
                        {hr % 6 === 0 ? `${hr}h` : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-border bg-bg-secondary px-3 py-2">
      <div className="text-[10px] text-text-subtle">{label}</div>
      <div className="mt-0.5 font-mono text-[18px] font-semibold text-text-strong">{value}</div>
    </div>
  );
}
