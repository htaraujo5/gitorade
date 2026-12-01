import { useMemo, useState, type ReactNode } from "react";
import { repositoriesForWorkspace, useAppStore } from "../../stores/appStore";
import { useT } from "../../i18n";
import logo from "../../assets/brand/logo.png";
import { IconRepos, IconPlus, IconStar } from "../Icons";

/** Start page — brand-forward, dense repo picker (no profile duplication). */
export function Dashboard() {
  const t = useT();
  const {
    repositories,
    profiles,
    workspaceProfileId,
    selectRepository,
    openRepositoryDialog,
    initRepositoryDialog,
    cloneRepository,
    toggleFavorite,
    removeRepository,
    health,
    bootLoading,
    bootError,
    busy,
  } = useAppStore();

  const [query, setQuery] = useState("");
  const [cloneOpen, setCloneOpen] = useState(false);
  const [cloneUrl, setCloneUrl] = useState("");

  const workspaceRepositories = useMemo(
    () => repositoriesForWorkspace(repositories, workspaceProfileId),
    [repositories, workspaceProfileId],
  );
  const workspaceProfile = profiles.find((profile) => profile.id === workspaceProfileId);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return workspaceRepositories;
    return workspaceRepositories.filter(
      (r) => r.name.toLowerCase().includes(q) || r.path.toLowerCase().includes(q),
    );
  }, [workspaceRepositories, query]);

  const favorites = filtered.filter((r) => r.isFavorite);
  const recent = [...filtered]
    .sort((a, b) => {
      const ta = a.lastOpenedAt ? Date.parse(a.lastOpenedAt) : 0;
      const tb = b.lastOpenedAt ? Date.parse(b.lastOpenedAt) : 0;
      return tb - ta;
    })
    .slice(0, 12);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-auto bg-bg">
      {/* Brand hero — one composition */}
      <div className="relative shrink-0 overflow-hidden border-b border-border px-8 pb-7 pt-8">
        <div
          className="pointer-events-none absolute inset-0 opacity-90"
          style={{
            background:
              "radial-gradient(ellipse 70% 80% at 12% 40%, rgba(107,92,255,0.22), transparent 55%), radial-gradient(ellipse 50% 60% at 85% 20%, rgba(224,64,160,0.12), transparent 50%)",
          }}
        />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="flex min-w-0 items-center gap-5">
            <img
              src={logo}
              alt=""
              className="h-[72px] w-[72px] shrink-0 object-contain drop-shadow-[0_8px_28px_rgba(107,92,255,0.4)]"
              aria-hidden
            />
            <div className="min-w-0">
              <div className="text-[28px] font-semibold tracking-tight text-text-strong">
                gitorade
              </div>
              <p className="mt-1 max-w-md text-[13px] text-text-muted">{t("dash.tagline")}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ActionBtn disabled={busy} onClick={() => setCloneOpen((v) => !v)} secondary>
              {t("common.clone")}
            </ActionBtn>
            <ActionBtn disabled={busy} onClick={() => void initRepositoryDialog()} secondary>
              {t("common.new")}
            </ActionBtn>
            <ActionBtn disabled={busy} onClick={() => void openRepositoryDialog()} primary>
              <IconRepos className="h-3.5 w-3.5" />
              {t("common.open")}
            </ActionBtn>
          </div>
        </div>
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-8 py-6">
        {(bootLoading || bootError || (health && !health.git.available)) && (
          <div className="rounded border border-border bg-bg-secondary px-4 py-3 text-[12px]">
            {bootLoading && <p className="text-text-muted">{t("common.checkingEnv")}</p>}
            {bootError && <p className="text-danger">{bootError}</p>}
            {health && !health.git.available && (
              <p className="text-warning">{health.git.message}</p>
            )}
          </div>
        )}

        {cloneOpen && (
          <form
            className="flex flex-wrap gap-2 rounded border border-border bg-bg-secondary p-3"
            onSubmit={(e) => {
              e.preventDefault();
              void cloneRepository(cloneUrl);
              setCloneUrl("");
              setCloneOpen(false);
            }}
          >
            <input
              className="min-w-[240px] flex-1 rounded border border-border bg-bg-deep px-3 py-2 text-[12px] outline-none focus:border-primary"
              placeholder="URL do remote (https / ssh)"
              value={cloneUrl}
              onChange={(e) => setCloneUrl(e.target.value)}
              required
              autoFocus
            />
            <button
              type="submit"
              disabled={busy || !cloneUrl.trim()}
              className="rounded bg-gradient-to-r from-brand-from to-brand-to px-4 py-2 text-[12px] font-medium text-white disabled:opacity-40"
            >
              Escolher pasta e clonar
            </button>
          </form>
        )}

        <div className="relative">
          <input
            className="w-full rounded border border-border bg-bg-secondary py-2.5 pl-3 pr-10 text-[13px] outline-none placeholder:text-text-subtle focus:border-primary"
            placeholder={t("dash.searchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={t("dash.searchPlaceholder")}
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded border border-border px-1.5 py-0.5 text-[10px] text-text-subtle">
            Ctrl+P
          </kbd>
        </div>

        {favorites.length > 0 && (
          <section>
            <SectionTitle icon={<IconStar className="h-3 w-3 text-warning" />}>
              {t("dash.favorites")}
            </SectionTitle>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {favorites.map((repo) => (
                <button
                  key={repo.id}
                  type="button"
                  onClick={() => void selectRepository(repo.id)}
                  className="rounded border border-border bg-bg-secondary px-3 py-3 text-left transition hover:border-primary/50 hover:bg-[#22262f]"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-warning" aria-hidden>
                      ★
                    </span>
                    <span className="truncate text-[13px] font-medium text-text-strong">
                      {repo.name}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-[11px] text-text-subtle" title={repo.path}>
                    {repo.path}
                  </div>
                  <div className="mt-2 font-mono text-[11px] text-branch-current">
                    {repo.branch ?? "—"}
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="min-h-0 flex-1">
          <SectionTitle icon={<IconRepos className="h-3 w-3" />}>
            {workspaceProfile
              ? t("dash.workspaceProjects", { name: workspaceProfile.name })
              : "Repositórios recentes"}
          </SectionTitle>
          {recent.length === 0 ? (
            <EmptyState
              busy={busy}
              onOpen={() => void openRepositoryDialog()}
              onClone={() => setCloneOpen(true)}
            />
          ) : (
            <ul className="overflow-hidden rounded border border-border bg-bg-secondary">
              {recent.map((repo, i) => (
                <li
                  key={repo.id}
                  className={`group flex items-center gap-3 px-3 py-2.5 ${
                    i > 0 ? "border-t border-border/80" : ""
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void selectRepository(repo.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded bg-surface text-[11px] font-semibold text-accent">
                      {repo.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-text-strong">
                        {repo.name}
                      </span>
                      <span className="block truncate text-[11px] text-text-subtle">
                        {repo.path}
                      </span>
                    </span>
                  </button>
                  <span className="hidden shrink-0 font-mono text-[11px] text-branch-current sm:inline">
                    {repo.branch ?? "—"}
                  </span>
                  <span className="hidden w-14 shrink-0 text-right text-[11px] text-text-subtle md:inline">
                    {relative(repo.lastOpenedAt)}
                  </span>
                  <button
                    type="button"
                    className="px-1 text-[12px] text-text-subtle opacity-0 hover:text-warning group-hover:opacity-100"
                    aria-label={repo.isFavorite ? "Remover favorito" : "Favoritar"}
                    onClick={() => void toggleFavorite(repo.id)}
                  >
                    {repo.isFavorite ? "★" : "☆"}
                  </button>
                  <button
                    type="button"
                    className="px-1 text-[12px] text-text-subtle opacity-0 hover:text-danger group-hover:opacity-100"
                    aria-label={`Remover ${repo.name}`}
                    onClick={() => void removeRepository(repo.id)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function EmptyState({
  busy,
  onOpen,
  onClone,
}: {
  busy: boolean;
  onOpen: () => void;
  onClone: () => void;
}) {
  const t = useT();
  return (
    <div className="flex flex-col items-center justify-center rounded border border-dashed border-border px-6 py-14 text-center">
      <IconPlus className="mb-3 h-8 w-8 text-border-strong" />
      <p className="text-[13px] text-text">{t("dash.empty")}</p>
      <p className="mt-1 max-w-sm text-[12px] text-text-subtle">{t("dash.tagline")}</p>
      <div className="mt-4 flex gap-2">
        <ActionBtn disabled={busy} onClick={onOpen} primary>
          {t("dash.openFolder")}
        </ActionBtn>
        <ActionBtn disabled={busy} onClick={onClone} secondary>
          {t("common.clone")} URL
        </ActionBtn>
      </div>
    </div>
  );
}

function SectionTitle({ children, icon }: { children: ReactNode; icon: ReactNode }) {
  return (
    <h2 className="mb-2.5 flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.08em] text-text-subtle">
      {icon}
      {children}
    </h2>
  );
}

function ActionBtn({
  children,
  onClick,
  disabled,
  primary,
  secondary,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  secondary?: boolean;
}) {
  const base =
    "inline-flex items-center gap-1.5 rounded px-3.5 py-2 text-[12px] font-medium transition disabled:opacity-40";
  if (primary) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`${base} bg-gradient-to-r from-brand-from to-brand-to text-white hover:brightness-110`}
      >
        {children}
      </button>
    );
  }
  if (secondary) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={onClick}
        className={`${base} border border-border bg-bg-secondary text-text hover:bg-surface`}
      >
        {children}
      </button>
    );
  }
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={base}>
      {children}
    </button>
  );
}

function relative(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "—";
  const mins = Math.floor((Date.now() - t) / 60000);
  if (mins < 1) return "agora";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}
