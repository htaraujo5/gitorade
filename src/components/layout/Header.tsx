import { useEffect, useRef, useState, type ReactNode } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { repositoriesForWorkspace, useAppStore } from "../../stores/appStore";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_GIT_HOOKS, PLUGIN_REPO_INSIGHTS } from "../../plugins/builtin";
import { usePrimaryRemoteHost } from "../plugins/RemoteHubActions";
import {
  IconBranch,
  IconChevronRight,
  IconCommit,
  IconFetch,
  IconHook,
  IconInsights,
  IconMerge,
  IconPull,
  IconPullRequest,
  IconPush,
  IconRefresh,
  IconSearch,
  IconStash,
  IconTerminal,
  IconUndo,
} from "../Icons";

/**
 * Second header row (GitKraken-style): repo/branch + git actions.
 * Only shown when the active shell tab is a repository.
 */
export function RepoToolbar() {
  const {
    repositories,
    workspaceProfileId,
    activeRepoId,
    selectRepository,
    status,
    remotes,
    branches,
    operation,
    setWorkspaceTab,
    checkoutBranch,
    refreshStatus,
    fetch,
    pull,
    push,
    setTerminalOpen,
    terminalOpen,
    selectCommit,
    busy,
    commitSearchOpen,
    setCommitSearchOpen,
    openStagingStash,
    setStagingPanelMode,
    undoLastCommit,
    workspaceTab,
  } = useAppStore();

  const hooksPluginEnabled = usePluginStore((s) =>
    Boolean(s.plugins.find((p) => p.id === PLUGIN_GIT_HOOKS)?.enabled),
  );
  const insightsPluginEnabled = usePluginStore((s) =>
    Boolean(s.plugins.find((p) => p.id === PLUGIN_REPO_INSIGHTS)?.enabled),
  );
  const remoteHost = usePrimaryRemoteHost();

  const repo = repositories.find((r) => r.id === activeRepoId);
  const branch = status?.branch ?? repo?.branch ?? "";
  const detached = Boolean(status?.headDetached);
  const branchDisplay = detached ? `HEAD @ ${status?.headShort ?? "…"}` : branch || "—";
  const opRunning = Boolean(operation && !operation.done);
  const disabled = !repo || busy || opRunning;
  const localBranches = branches.filter((b) => !b.isRemote);
  const changeCount = (status?.staged.length ?? 0) + (status?.unstaged.length ?? 0);
  const conflictCount = status?.conflicts?.length ?? 0;

  return (
    <header className="relative z-40 shrink-0 border-b border-border bg-bg-secondary">
      <div className="flex h-[44px] items-center gap-3 px-2.5">
        <div className="flex min-w-0 items-end gap-2">
          <Breadcrumb
            label="repository"
            value={
              <HeaderSelect
                value={activeRepoId ?? ""}
                display={repo?.name ?? "—"}
                options={repositoriesForWorkspace(repositories, workspaceProfileId).map((r) => ({
                  value: r.id,
                  label: r.name,
                }))}
                onChange={(id) => void selectRepository(id)}
                maxWidth={150}
              />
            }
          />
          <IconChevronRight className="mb-1 h-3.5 w-3.5 text-text-subtle" />
          <Breadcrumb
            label="branch"
            value={
              <HeaderSelect
                value={detached ? "__detached__" : branch}
                display={branchDisplay}
                accent={!detached}
                warn={detached}
                disabled={disabled || (localBranches.length === 0 && !detached)}
                options={[
                  ...(detached
                    ? [
                        {
                          value: "__detached__",
                          label: branchDisplay,
                        },
                      ]
                    : []),
                  ...localBranches.map((b) => ({
                    value: b.name,
                    label: b.name,
                  })),
                ]}
                onChange={(name) => {
                  if (name === "__detached__" || name === branch) return;
                  void checkoutBranch(name);
                }}
                maxWidth={160}
              />
            }
          />
          {conflictCount > 0 ? (
            <button
              type="button"
              className="mb-0.5 rounded bg-warning/20 px-1.5 py-0.5 text-[9px] font-medium text-warning"
              onClick={() => {
                void selectCommit(null);
                setWorkspaceTab("graph");
              }}
            >
              ⚠ {conflictCount} conflict{conflictCount === 1 ? "" : "s"}
            </button>
          ) : (
            changeCount > 0 && (
              <button
                type="button"
                className="mb-0.5 rounded bg-warning/10 px-1.5 py-0.5 font-mono text-[9px] font-normal text-warning"
                onClick={() => {
                  void selectCommit(null);
                  setWorkspaceTab("graph");
                }}
              >
                // WIP · {changeCount.toLocaleString()}
              </button>
            )
          )}
        </div>

        <div
          className="mx-auto flex h-full items-center gap-px"
          role="toolbar"
          aria-label="Ações Git"
        >
          <Tool
            label="Undo"
            icon={<IconUndo className="h-5 w-5" />}
            disabled={disabled || !status?.headShort || Boolean(status?.inProgress)}
            onClick={() => void undoLastCommit()}
          />
          <Tool
            label="Commit"
            icon={<IconCommit className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => {
              void selectCommit(null);
              setWorkspaceTab("graph");
              setStagingPanelMode("commit");
            }}
          />
          <Tool
            label="Pull"
            icon={<IconPull className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => void pull()}
          />
          <Tool
            label="Push"
            icon={<IconPush className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => void push()}
          />
          <Tool
            label="Fetch"
            icon={<IconFetch className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => void fetch()}
          />
          <Tool
            label="Branch"
            icon={<IconBranch className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => setWorkspaceTab("branches")}
          />
          <Tool
            label="Merge"
            icon={<IconMerge className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => setWorkspaceTab("branches")}
          />
          <Tool
            label="Stash"
            icon={<IconStash className="h-5 w-5" />}
            disabled={disabled}
            onClick={() => openStagingStash()}
          />
          <div className="mx-1 h-7 w-px bg-border" />
          <Tool
            label="Terminal"
            icon={<IconTerminal className="h-5 w-5" />}
            disabled={false}
            active={terminalOpen}
            onClick={() => setTerminalOpen(!terminalOpen)}
          />
          {hooksPluginEnabled && (
            <Tool
              label="Hooks"
              icon={<IconHook className="h-5 w-5" />}
              disabled={disabled}
              active={workspaceTab === "hooks"}
              onClick={() => setWorkspaceTab(workspaceTab === "hooks" ? "graph" : "hooks")}
            />
          )}
          {insightsPluginEnabled && (
            <Tool
              label="Insights"
              icon={<IconInsights className="h-5 w-5" />}
              disabled={disabled}
              active={workspaceTab === "insights"}
              onClick={() => setWorkspaceTab(workspaceTab === "insights" ? "graph" : "insights")}
            />
          )}
          {remoteHost && (
            <Tool
              label={remoteHost.provider === "gitlab" ? "MR" : "PR"}
              icon={<IconPullRequest className="h-5 w-5" />}
              disabled={disabled || !branch || detached}
              onClick={() => {
                if (branch) void openUrl(remoteHost.compareBranchUrl(branch));
              }}
            />
          )}
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <Tool
            label="Search"
            icon={<IconSearch className="h-5 w-5" />}
            disabled={disabled}
            active={commitSearchOpen}
            onClick={() => {
              setWorkspaceTab("graph");
              if (commitSearchOpen) void useAppStore.getState().clearCommitSearch();
              else setCommitSearchOpen(true);
            }}
          />
          <button
            type="button"
            title={
              remotes.length === 0
                ? "Refresh · sem remote"
                : `Refresh · ${remotes.map((r) => r.name).join(", ")}`
            }
            disabled={disabled}
            onClick={() => void refreshStatus()}
            className="rounded p-1.5 text-[#b8bcc6] hover:bg-surface-hover hover:text-text-strong disabled:opacity-40"
          >
            <IconRefresh className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}

function Breadcrumb({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-[8px] font-normal uppercase tracking-[0.06em] text-text-subtle">
        {label}
      </span>
      {value}
    </div>
  );
}

function HeaderSelect({
  value,
  display,
  options,
  onChange,
  disabled,
  accent,
  warn,
  maxWidth = 140,
}: {
  value: string;
  display: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  accent?: boolean;
  warn?: boolean;
  maxWidth?: number;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const tone = warn ? "text-warning" : accent ? "text-branch-current" : "text-text";
  const chevron = warn ? "text-warning" : accent ? "text-branch-current" : "text-text-subtle";

  return (
    <div ref={rootRef} className="relative min-w-0">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={`flex max-w-full items-center gap-1 rounded px-1 py-0.5 text-left outline-none hover:bg-surface-hover disabled:cursor-not-allowed disabled:opacity-50 ${
          open ? "bg-surface-hover ring-1 ring-primary/60" : ""
        } ${warn ? "ring-1 ring-warning/35" : ""}`}
        style={{ maxWidth }}
        title={warn ? "HEAD detached — escolha uma branch para voltar" : undefined}
      >
        <span className={`min-w-0 truncate text-[11px] font-normal ${tone}`}>{display}</span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          className={`shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""} ${chevron}`}
          aria-hidden
        >
          <path
            d="M4 6l4 4 4-4"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {open && (
        <div
          className="gk-pop absolute left-0 top-[calc(100%+4px)] z-[60] max-h-64 min-w-[160px] overflow-auto rounded-md border border-border-strong bg-surface py-1 shadow-2xl shadow-black/50"
          style={{ width: Math.max(maxWidth, 180) }}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2 text-[11px] text-text-muted">Nenhum item</div>
          ) : (
            options.map((opt) => {
              const selected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className={`flex w-full items-center px-3 py-1.5 text-left text-[11px] hover:bg-surface-hover ${
                    selected ? "bg-primary-soft text-text" : "text-text"
                  }`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span className="truncate">{opt.label}</span>
                  {selected && (
                    <span className="ml-auto pl-2 text-[10px] text-branch-current">✓</span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function Tool({
  icon,
  label,
  disabled,
  onClick,
  active,
}: {
  icon: ReactNode;
  label: string;
  disabled: boolean;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      title={label}
      className={`group relative flex w-[50px] flex-col items-center justify-center gap-0.5 rounded px-0.5 py-1 transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-28 ${
        active
          ? "bg-surface-hover text-text-strong"
          : "text-text-muted hover:bg-surface-hover hover:text-text-strong"
      }`}
    >
      <span className="text-[8px] font-normal leading-none tracking-[0.04em] text-text-muted transition-colors group-hover:text-text">
        {label}
      </span>
      <span className="leading-none transition-transform duration-150 group-hover:scale-110">
        {icon}
      </span>
      {active && (
        <span className="absolute bottom-0 left-2 right-2 h-0.5 rounded-full bg-primary" />
      )}
    </button>
  );
}

/** @deprecated use RepoToolbar — kept for any leftover imports */
export const Header = RepoToolbar;
