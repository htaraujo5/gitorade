import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import * as api from "../../lib/api";
import type { FileChange } from "../../lib/api";
import { requireDangerousConfirm } from "../../lib/dangerousConfirm";
import { IconBranch, IconChevronRight, IconStash } from "../Icons";
import { ConventionalCommitBar } from "../plugins/ConventionalCommitBar";
import { AiCommitButton } from "../plugins/AiCommitButton";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";

type ViewMode = "path" | "tree";

function relativeTime(iso?: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}

/**
 * Commit panel like GitKraken:
 * - file changes (unstaged / staged)
 * - unified Commit | Stash | Sync writing block
 */
export function StagingPanel() {
  const {
    status,
    stage,
    unstage,
    discardPaths,
    discardAllChanges,
    selectFile,
    selectedFile,
    commitMessage,
    setCommitMessage,
    commit,
    push,
    busy,
    remotes,
    addRemote,
    repositories,
    activeRepoId,
    profiles,
    commitOverrideProfileId,
    stagingPanelMode,
    setStagingPanelMode,
    stash,
    createStash,
    applyStash,
    dropStash,
    addToGitignore,
    openFileInspector,
    openWorkingFile,
  } = useAppStore();

  const [description, setDescription] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("path");
  const [amend, setAmend] = useState(false);
  const [fileMenu, setFileMenu] = useState<{ x: number; y: number; file: FileChange } | null>(null);
  const [pushAfter, setPushAfter] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(true);
  const [stashMessage, setStashMessage] = useState("");
  const [stashDescription, setStashDescription] = useState("");

  const repo = repositories.find((r) => r.id === activeRepoId);
  const activeProfile =
    profiles.find((p) => p.id === commitOverrideProfileId) ??
    repo?.activeProfile ??
    profiles[0] ??
    null;

  const staged = status?.staged ?? [];
  const unstaged = status?.unstaged ?? [];
  const total = staged.length + unstaged.length;
  const summaryLen = commitMessage.length;
  const mode = stagingPanelMode === "stash" ? "stash" : "commit";

  const primaryDisabled =
    !repo ||
    busy ||
    !activeProfile ||
    (!amend &&
      ((staged.length > 0 && !commitMessage.trim()) ||
        (staged.length === 0 && unstaged.length === 0)));

  const canStashPush = total > 0 && !busy;

  const toggleAmend = async (checked: boolean) => {
    setAmend(checked);
    if (!checked || !activeRepoId || commitMessage.trim() || description.trim()) return;
    try {
      const previous = (await api.getHeadMessage(activeRepoId)).trim();
      const [summary, ...rest] = previous.split("\n");
      setCommitMessage(summary ?? "");
      setDescription(rest.join("\n").trim());
    } catch {
      // Without HEAD there's nothing to prefill; the backend rejects the amend itself.
    }
  };

  const runCommit = async () => {
    if (staged.length === 0 && !amend) {
      void stage(unstaged.map((f) => f.path));
      return;
    }
    const rewritesPushed = amend && Boolean(status?.upstream) && (status?.ahead ?? 0) === 0;
    const summary = commitMessage.trim();
    const body = description.trim();
    if (body) setCommitMessage(`${summary}\n\n${body}`);
    setDescription("");
    await commit({ amend });
    setAmend(false);
    if (pushAfter) void push({ force: rewritesPushed });
  };

  const openFileMenu = (file: FileChange, e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setFileMenu({ x: e.clientX, y: e.clientY, file });
  };

  const fileMenuItems = (file: FileChange): ContextMenuItem[] => {
    const slash = file.path.lastIndexOf("/");
    const dir = slash >= 0 ? file.path.slice(0, slash) : "";
    const base = slash >= 0 ? file.path.slice(slash + 1) : file.path;
    const dot = base.lastIndexOf(".");
    const ext = dot > 0 ? base.slice(dot) : "";
    const untracked = file.status === "untracked";
    const items: ContextMenuItem[] = [
      file.staged
        ? {
            type: "item",
            label: "Unstage",
            disabled: busy,
            onClick: () => void unstage([file.path]),
          }
        : { type: "item", label: "Stage", disabled: busy, onClick: () => void stage([file.path]) },
      {
        type: "item",
        label: "Descartar alterações…",
        danger: true,
        disabled: busy,
        onClick: () => void discardPaths([file.path]),
      },
      { type: "separator" },
      {
        type: "item",
        label: "Histórico do arquivo",
        disabled: untracked,
        onClick: () => openFileInspector(file.path, { mode: "history" }),
      },
      {
        type: "item",
        label: "Blame",
        disabled: untracked || file.status === "added",
        onClick: () => openFileInspector(file.path, { mode: "blame" }),
      },
    ];
    // .gitignore has no effect on files git already tracks.
    if (untracked) {
      items.push(
        { type: "separator" },
        {
          type: "item",
          label: `Ignorar ${base}`,
          disabled: busy,
          onClick: () => void addToGitignore(`/${file.path}`),
        },
      );
      if (ext) {
        items.push({
          type: "item",
          label: `Ignorar todos *${ext}`,
          disabled: busy,
          onClick: () => void addToGitignore(`*${ext}`),
        });
      }
      if (dir) {
        items.push({
          type: "item",
          label: `Ignorar pasta ${dir}/`,
          disabled: busy,
          onClick: () => void addToGitignore(`/${dir}/`),
        });
      }
    }
    items.push(
      { type: "separator" },
      {
        type: "item",
        label: "Abrir arquivo",
        disabled: file.status === "deleted",
        onClick: () => void openWorkingFile(file.path),
      },
      {
        type: "item",
        label: "Copiar caminho",
        onClick: () => void navigator.clipboard.writeText(file.path),
      },
    );
    return items;
  };

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-border bg-bg-secondary">
      <div className="flex items-center justify-between gap-2 border-b border-border px-2.5 py-2">
        <div className="min-w-0 text-[11px] font-normal leading-snug text-text-muted">
          <span className="text-text">{total.toLocaleString()}</span> file changes
          {status?.branch ? <span className="text-text-subtle"> on {status.branch}</span> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {total > 0 && (
            <button
              type="button"
              disabled={busy}
              title="Descartar todas as alterações"
              onClick={() => void discardAllChanges()}
              className="rounded border border-danger/50 px-1.5 py-0.5 text-[9px] font-medium text-danger hover:bg-danger/15 disabled:opacity-40"
            >
              Discard all
            </button>
          )}
          <div className="flex rounded border border-border p-px text-[9px]">
            <ToggleBtn active={viewMode === "path"} onClick={() => setViewMode("path")}>
              Path
            </ToggleBtn>
            <ToggleBtn active={viewMode === "tree"} onClick={() => setViewMode("tree")}>
              Tree
            </ToggleBtn>
          </div>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-auto">
        <FileSection
          title="Unstaged Files"
          files={unstaged}
          viewMode={viewMode}
          allLabel="Stage All Changes"
          onAll={() => void stage(unstaged.map((f) => f.path))}
          onOne={(p) => void stage([p])}
          onDiscard={(p) => void discardPaths([p])}
          onDiscardAll={() => void discardPaths(unstaged.map((f) => f.path))}
          onSelect={(f) => void selectFile(f)}
          onContextMenu={openFileMenu}
          selected={selectedFile}
          disabled={busy}
          allAccent="success"
          showDiscard
        />
        <FileSection
          title="Staged Files"
          files={staged}
          viewMode={viewMode}
          allLabel="Unstage All Changes"
          onAll={() => void unstage(staged.map((f) => f.path))}
          onOne={(p) => void unstage([p])}
          onDiscard={(p) => void discardPaths([p])}
          onDiscardAll={() => void discardPaths(staged.map((f) => f.path))}
          onSelect={(f) => void selectFile(f)}
          onContextMenu={openFileMenu}
          selected={selectedFile}
          disabled={busy}
          allAccent="muted"
          showDiscard
        />
        {remotes.length === 0 && <RemoteQuickAdd busy={busy} onAdd={addRemote} />}
      </div>

      {fileMenu && (
        <ContextMenu
          x={fileMenu.x}
          y={fileMenu.y}
          items={fileMenuItems(fileMenu.file)}
          onClose={() => setFileMenu(null)}
        />
      )}

      <div className="shrink-0 border-t border-border bg-bg p-2">
        <div className="overflow-hidden rounded-md border border-border bg-bg-secondary">
          <div className="flex border-b border-border">
            <PanelTab
              active={mode === "commit"}
              onClick={() => setStagingPanelMode("commit")}
              title="Commit"
            >
              <IconBranch className="h-3.5 w-3.5" />
              Commit
            </PanelTab>
            <PanelTab
              active={mode === "stash"}
              onClick={() => setStagingPanelMode("stash")}
              title="Stash"
            >
              <IconStash className="h-3.5 w-3.5" />
              {stash.length > 0 ? <span className="tabular-nums">{stash.length}</span> : null}
            </PanelTab>
          </div>

          <div className="max-h-[280px] space-y-2 overflow-auto p-2.5">
            {mode === "commit" && (
              <>
                <label className="flex items-center gap-1.5 text-[10px] text-text-muted">
                  <input
                    type="checkbox"
                    checked={amend}
                    disabled={!repo || busy}
                    onChange={(e) => void toggleAmend(e.target.checked)}
                    className="h-3 w-3 rounded border-border"
                  />
                  Amend previous commit
                </label>

                <ConventionalCommitBar
                  commitMessage={commitMessage}
                  onChangeMessage={setCommitMessage}
                  disabled={!repo || busy}
                />

                <AiCommitButton
                  hasStaged={staged.length > 0}
                  disabled={!repo || busy}
                  onApply={(summary, desc) => {
                    setCommitMessage(summary);
                    if (desc) setDescription(desc);
                  }}
                />

                <div className="relative overflow-hidden rounded border border-border bg-bg-deep">
                  <span
                    className={`pointer-events-none absolute right-2 top-2 text-[9px] tabular-nums ${
                      summaryLen > 72 ? "text-warning" : "text-text-subtle"
                    }`}
                  >
                    {Math.max(0, 72 - summaryLen)}
                  </span>
                  <input
                    className="h-9 w-full bg-transparent px-2 pr-8 text-[13px] leading-snug text-text-strong outline-none ring-0 placeholder:text-text-subtle focus:outline-none focus:ring-0"
                    placeholder="Commit summary"
                    value={commitMessage}
                    disabled={!repo || busy}
                    maxLength={200}
                    onChange={(e) => setCommitMessage(e.target.value)}
                  />
                  <textarea
                    className="h-16 w-full resize-none bg-transparent px-2 pb-1.5 text-[11px] leading-snug text-text-strong outline-none ring-0 placeholder:text-text-subtle focus:outline-none focus:ring-0"
                    placeholder="Description"
                    value={description}
                    disabled={!repo || busy}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setOptionsOpen((v) => !v)}
                    className="flex w-full items-center gap-1 text-[10px] text-text-muted transition-colors hover:text-text"
                  >
                    <IconChevronRight
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        optionsOpen ? "rotate-90 text-text" : ""
                      }`}
                    />
                    Commit options
                  </button>
                  <div className="gk-collapse" data-open={optionsOpen ? "true" : "false"}>
                    <div>
                      <label className="mt-1.5 flex items-center gap-1.5 pl-4 text-[10px] text-text-muted">
                        <input
                          type="checkbox"
                          checked={pushAfter}
                          onChange={(e) => setPushAfter(e.target.checked)}
                          className="h-3 w-3 rounded border-border"
                        />
                        Push after committing
                      </label>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={primaryDisabled}
                  onClick={() => void runCommit()}
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-success bg-success/15 py-2 text-[12px] font-medium text-branch-current hover:bg-success/25 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <IconBranch className="h-3.5 w-3.5" />
                  {amend
                    ? `Amend ${status?.headShort ?? "HEAD"}`
                    : staged.length === 0
                      ? "Stage Changes to Commit"
                      : `Commit to ${status?.branch ?? "HEAD"}`}
                </button>

                {!activeProfile && (
                  <p className="text-[10px] text-warning">
                    Selecione um perfil no menu do canto superior direito.
                  </p>
                )}
                {amend && (
                  <p className="text-[10px] leading-snug text-text-muted">
                    Substitui o último commit com os arquivos staged e a mensagem acima (vazia
                    mantém a atual).
                    {pushAfter ? " O push será feito com --force-with-lease." : ""}
                  </p>
                )}
              </>
            )}

            {mode === "stash" && (
              <>
                <div className="overflow-hidden rounded border border-border bg-bg-deep">
                  <input
                    className="h-9 w-full bg-transparent px-2 text-[13px] leading-snug text-text-strong outline-none ring-0 placeholder:text-text-subtle focus:outline-none focus:ring-0"
                    placeholder="Stash title"
                    value={stashMessage}
                    disabled={!canStashPush && total === 0}
                    onChange={(e) => setStashMessage(e.target.value)}
                  />
                  <textarea
                    className="h-16 w-full resize-none bg-transparent px-2 pb-1.5 text-[11px] leading-snug text-text-strong outline-none ring-0 placeholder:text-text-subtle focus:outline-none focus:ring-0"
                    placeholder="Description"
                    value={stashDescription}
                    disabled={!canStashPush && total === 0}
                    onChange={(e) => setStashDescription(e.target.value)}
                  />
                </div>

                <button
                  type="button"
                  disabled={!canStashPush}
                  title={
                    total === 0 ? "Sem alterações para guardar" : "Guardar alterações no stash"
                  }
                  onClick={() => {
                    const title = stashMessage.trim();
                    const body = stashDescription.trim();
                    const msg = title && body ? `${title}\n\n${body}` : title || body || undefined;
                    void createStash(msg);
                    setStashMessage("");
                    setStashDescription("");
                  }}
                  className="flex w-full items-center justify-center gap-1.5 rounded border border-success bg-success/15 py-2 text-[12px] font-medium text-branch-current hover:bg-success/25 disabled:cursor-not-allowed disabled:opacity-35"
                >
                  <IconStash className="h-3.5 w-3.5" />
                  Stage Changes to Stash
                </button>

                <div className="max-h-28 overflow-auto rounded border border-border/80">
                  {stash.length === 0 ? (
                    <p className="px-2 py-2 text-[10px] text-text-subtle">
                      {total === 0
                        ? "Nenhum stash · working tree limpo"
                        : `${total} alteração(ões) prontas para stash`}
                    </p>
                  ) : (
                    <ul>
                      {stash.map((entry) => (
                        <li
                          key={entry.selector}
                          className="border-b border-border/50 px-2 py-1.5 last:border-0"
                        >
                          <div className="truncate text-[11px] text-text-strong">
                            {entry.message || entry.selector}
                          </div>
                          <div className="mt-0.5 font-mono text-[9px] text-text-subtle">
                            {entry.selector}
                            {entry.authoredAt ? ` · ${relativeTime(entry.authoredAt)}` : ""}
                          </div>
                          <div className="mt-1 flex gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              className="text-[10px] text-primary hover:underline disabled:opacity-40"
                              onClick={() => void applyStash(entry.selector, false)}
                            >
                              Apply
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              className="text-[10px] text-primary hover:underline disabled:opacity-40"
                              onClick={() => void applyStash(entry.selector, true)}
                            >
                              Pop
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              className="text-[10px] text-danger hover:underline disabled:opacity-40"
                              onClick={async () => {
                                if (
                                  await requireDangerousConfirm(`Remover ${entry.selector}?`, {
                                    title: "Drop stash",
                                    confirmLabel: "Remover",
                                  })
                                ) {
                                  void dropStash(entry.selector);
                                }
                              }}
                            >
                              Drop
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}

function PanelTab({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`flex min-w-0 flex-1 items-center justify-center gap-1 border-b-2 px-1 py-1.5 text-[10px] font-medium ${
        active
          ? "border-primary bg-primary-soft/35 text-text-strong"
          : "border-transparent text-text-subtle hover:bg-surface hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function ToggleBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded px-1.5 py-0.5 ${
        active ? "bg-surface-hover text-text-strong" : "text-text-subtle"
      }`}
    >
      {children}
    </button>
  );
}

function FileSection({
  title,
  files,
  viewMode,
  allLabel,
  onAll,
  onOne,
  onDiscard,
  onDiscardAll,
  onSelect,
  onContextMenu,
  selected,
  disabled,
  allAccent,
  showDiscard,
}: {
  title: string;
  files: FileChange[];
  viewMode: ViewMode;
  allLabel: string;
  onAll: () => void;
  onOne: (path: string) => void;
  onDiscard?: (path: string) => void;
  onDiscardAll?: () => void;
  onSelect: (f: FileChange) => void;
  onContextMenu: (f: FileChange, e: MouseEvent) => void;
  selected: { path: string; staged: boolean } | null;
  disabled: boolean;
  allAccent: "success" | "muted";
  showDiscard?: boolean;
}) {
  const display = useMemo(() => {
    if (viewMode === "path") return files;
    return [...files].sort((a, b) => a.path.localeCompare(b.path));
  }, [files, viewMode]);

  const MAX = 500;
  const visible = display.slice(0, MAX);
  const rest = display.length - visible.length;

  return (
    <div className="border-b border-border/80">
      <div className="px-2.5 py-1.5 text-[9px] font-normal uppercase tracking-[0.08em] text-text-subtle">
        {title} ({files.length.toLocaleString()})
      </div>
      {files.length > 0 && (
        <div className="mx-2 mb-1.5 flex flex-col gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={onAll}
            className={`w-full rounded py-1.5 text-[11px] font-normal disabled:opacity-40 ${
              allAccent === "success"
                ? "bg-success text-white hover:bg-success-hover"
                : "border border-border text-text hover:bg-surface-hover"
            }`}
          >
            {allLabel}
          </button>
          {showDiscard && onDiscardAll && (
            <button
              type="button"
              disabled={disabled}
              onClick={onDiscardAll}
              className="w-full rounded border border-danger/40 py-1 text-[10px] font-medium text-danger hover:bg-danger/12 disabled:opacity-40"
            >
              Discard {allAccent === "success" ? "Unstaged" : "Staged"}
            </button>
          )}
        </div>
      )}
      {files.length === 0 ? (
        <p className="px-2.5 pb-2 text-[10px] text-text-subtle">No files</p>
      ) : (
        <ul className="pb-1">
          {visible.map((file) => {
            const isSel = selected?.path === file.path && selected.staged === file.staged;
            const base = file.path.includes("/")
              ? file.path.slice(file.path.lastIndexOf("/") + 1)
              : file.path;
            const dir = file.path.includes("/")
              ? file.path.slice(0, file.path.lastIndexOf("/"))
              : "";
            return (
              <li key={`${file.staged}-${file.path}`}>
                <div
                  className={`group flex h-6 items-center gap-1 px-1.5 ${
                    isSel ? "bg-primary-soft" : "hover:bg-surface"
                  }`}
                  onContextMenu={(e) => onContextMenu(file, e)}
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
                    onClick={() => onSelect(file)}
                    title={file.path}
                  >
                    <StatusGlyph status={file.status} />
                    <span className="min-w-0 truncate font-mono text-[11px] leading-none text-text">
                      {viewMode === "tree" && dir ? (
                        <>
                          <span className="text-text-subtle">{dir}/</span>
                          {base}
                        </>
                      ) : (
                        base
                      )}
                    </span>
                  </button>
                  {showDiscard && onDiscard && (
                    <button
                      type="button"
                      disabled={disabled}
                      title="Discard"
                      className="invisible shrink-0 rounded px-1 text-[9px] font-medium text-danger group-hover:visible hover:bg-surface-hover disabled:opacity-40"
                      onClick={() => onDiscard(file.path)}
                    >
                      ✕
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    title={allAccent === "success" ? "Stage" : "Unstage"}
                    className="invisible shrink-0 rounded px-1 text-[9px] font-medium text-primary group-hover:visible hover:bg-surface-hover disabled:opacity-40"
                    onClick={() => onOne(file.path)}
                  >
                    {allAccent === "success" ? "+" : "−"}
                  </button>
                </div>
              </li>
            );
          })}
          {rest > 0 && (
            <li className="px-2.5 py-1.5 text-[10px] text-text-subtle">
              +{rest.toLocaleString()} more
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function StatusGlyph({ status }: { status: string }) {
  if (status === "added" || status === "untracked") {
    return (
      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[11px] font-bold leading-none text-branch-current">
        +
      </span>
    );
  }
  if (status === "deleted") {
    return (
      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[11px] font-bold leading-none text-danger">
        −
      </span>
    );
  }
  return (
    <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[10px] font-bold leading-none text-warning">
      /
    </span>
  );
}

function RemoteQuickAdd({
  onAdd,
  busy,
}: {
  onAdd: (name: string, url: string) => Promise<void>;
  busy: boolean;
}) {
  const [url, setUrl] = useState("");
  return (
    <div className="m-2 rounded border border-warning/30 bg-warning/8 p-2">
      <div className="mb-1 text-[9px] font-bold uppercase tracking-wide text-warning">
        Sem remote
      </div>
      <p className="mb-1.5 text-[10px] leading-snug text-[#a89050]">
        Este repositório não tem remote no Git (git remote -v vazio). Cole a URL do origin
        (Azure/GitHub) para Push/Pull/Fetch.
      </p>
      <form
        className="flex gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          if (!url.trim()) return;
          void onAdd("origin", url.trim());
          setUrl("");
        }}
      >
        <input
          className="min-w-0 flex-1 rounded border border-border bg-bg px-1.5 py-1 text-[10px] outline-none focus:border-primary"
          placeholder="https://… ou git@…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <button
          type="submit"
          disabled={busy || !url.trim()}
          className="rounded bg-warning px-1.5 py-1 text-[9px] font-semibold text-black disabled:opacity-40"
        >
          Add
        </button>
      </form>
    </div>
  );
}
