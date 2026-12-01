import { useMemo, useState, type MouseEvent, type ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import { promptText } from "../../stores/dialogStore";
import { validateRefName } from "../../lib/refName";
import { useT } from "../../i18n";
import {
  IconBranch,
  IconChevronRight,
  IconCloud,
  IconGithub,
  IconLaptop,
  IconTag,
} from "../Icons";
import { ContextMenu, type ContextMenuItem } from "./ContextMenu";
import { buildBranchTree, type BranchTreeNode } from "../../lib/branchTree";
import { remotesLookLikeGithub } from "../../lib/refDecorate";

type MenuState =
  | {
      kind: "branch";
      x: number;
      y: number;
      branch: string;
      isRemote: boolean;
      isCurrent: boolean;
    }
  | {
      kind: "tag";
      x: number;
      y: number;
      name: string;
    }
  | {
      kind: "remote";
      x: number;
      y: number;
      name: string;
      url: string | null;
    }
  | {
      kind: "empty";
      x: number;
      y: number;
    };

/**
 * LOCAL / REMOTE sidebar with folder grouping (fix/, feat/, …):
 * - 1 click = select
 * - 2 clicks = checkout
 * - right-click = actions
 * - drag branch onto another = merge
 */
export function BranchSidebar() {
  const t = useT();
  const {
    branches,
    tags,
    branchFilter,
    setBranchFilter,
    checkoutBranch,
    createBranch,
    promptCreateBranch,
    promptCreateTag,
    deleteTag,
    pushTags,
    deleteRemoteTag,
    renameBranch,
    deleteBranch,
    deleteRemoteBranch,
    promptAddRemote,
    promptEditRemote,
    promptRenameRemote,
    removeRemote,
    fetch,
    requestMerge,
    busy,
    status,
    remotes,
    selectedBranchName,
    focusBranchInGraph,
    focusTagInGraph,
    selectCommit,
    setSelectedBranchName,
    graph,
    filteredCommits,
  } = useAppStore();

  const [newName, setNewName] = useState("");
  const [adding, setAdding] = useState(false);
  /** Optional start point when creating from context menu (branch/tag). */
  const [createFrom, setCreateFrom] = useState<string | undefined>(undefined);
  const [localOpen, setLocalOpen] = useState(true);
  const [remoteOpen, setRemoteOpen] = useState(true);
  const [tagsOpen, setTagsOpen] = useState(true);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  /** Collapsed folder keys: "local:fix", "remote:origin/feat", … */
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  const current = status?.branch ?? branches.find((b) => b.isCurrent)?.name ?? null;
  const detached = Boolean(status?.headDetached);
  const detachedShort = status?.headShort ?? null;

  const focusDetachedHead = () => {
    setSelectedBranchName("HEAD");
    const commits = filteredCommits ?? graph?.commits ?? [];
    const tip =
      commits.find(
        (c) => detachedShort && (c.shortHash === detachedShort || c.hash.startsWith(detachedShort)),
      )?.hash ?? null;
    if (tip) void selectCommit(tip);
  };

  const filtered = useMemo(() => {
    const q = branchFilter.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter((b) => b.name.toLowerCase().includes(q));
  }, [branches, branchFilter]);

  const filteredTags = useMemo(() => {
    const q = branchFilter.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter((tag) => tag.name.toLowerCase().includes(q));
  }, [tags, branchFilter]);

  const local = filtered.filter((b) => !b.isRemote);
  const remoteBranches = filtered.filter((b) => b.isRemote);
  const localTree = useMemo(() => buildBranchTree(local), [local]);
  const useGithub = remotesLookLikeGithub(remotes);
  const RemoteIcon = useGithub ? IconGithub : IconCloud;

  const toggleFolder = (key: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openCreate = (from?: string) => {
    const base = from ? `${from.replace(/^.*\//, "")}-` : "";
    setCreateFrom(from);
    setNewName(base);
    setAdding(true);
  };

  const openCreateTag = (commit?: string | null) => void promptCreateTag(commit);
  const defaultRemote = remotes.find((r) => r.name === "origin")?.name ?? remotes[0]?.name ?? null;

  const doMerge = async (source: string, target: string) => {
    if (source === target) return;
    await requestMerge(source, target);
  };

  const selectBranch = (name: string) => {
    void focusBranchInGraph(name);
  };

  const menuItems = (m: MenuState): ContextMenuItem[] => {
    if (m.kind === "empty") {
      return [
        {
          type: "item",
          label: "Nova branch…",
          onClick: () => openCreate(),
        },
        {
          type: "item",
          label: "Nova tag no HEAD…",
          disabled: busy,
          onClick: () => openCreateTag(),
        },
        {
          type: "item",
          label: "Adicionar remote…",
          disabled: busy,
          onClick: () => void promptAddRemote(),
        },
      ];
    }

    if (m.kind === "remote") {
      return [
        {
          type: "item",
          label: `Fetch ${m.name}`,
          disabled: busy,
          onClick: () => void fetch({ remote: m.name }),
        },
        { type: "separator" },
        {
          type: "item",
          label: "Editar URL…",
          disabled: busy,
          onClick: () => void promptEditRemote(m.name),
        },
        {
          type: "item",
          label: `Renomear ${m.name}…`,
          disabled: busy,
          onClick: () => void promptRenameRemote(m.name),
        },
        {
          type: "item",
          label: `Remover ${m.name}…`,
          danger: true,
          disabled: busy,
          onClick: () => void removeRemote(m.name),
        },
        { type: "separator" },
        {
          type: "item",
          label: "Copiar URL",
          disabled: !m.url,
          onClick: () => void navigator.clipboard.writeText(m.url ?? ""),
        },
      ];
    }

    if (m.kind === "tag") {
      return [
        {
          type: "item",
          label: "Focus in graph",
          onClick: () => void focusTagInGraph(m.name),
        },
        {
          type: "item",
          label: "Create branch from tag…",
          onClick: () => openCreate(m.name),
        },
        { type: "separator" },
        {
          type: "item",
          label: defaultRemote ? `Push tag para ${defaultRemote}` : "Push tag (sem remote)",
          disabled: busy || !defaultRemote,
          onClick: () => void pushTags({ tag: m.name }),
        },
        {
          type: "item",
          label: defaultRemote ? `Excluir tag de ${defaultRemote}…` : "Excluir tag remota",
          danger: true,
          disabled: busy || !defaultRemote,
          onClick: () => void deleteRemoteTag(m.name),
        },
        { type: "separator" },
        {
          type: "item",
          label: `Delete tag ${m.name}…`,
          danger: true,
          disabled: busy,
          onClick: () => void deleteTag(m.name),
        },
        { type: "separator" },
        {
          type: "item",
          label: "Copy tag name",
          onClick: () => void navigator.clipboard.writeText(m.name),
        },
      ];
    }

    const short = m.branch.replace(/^.*\//, "");
    const items: ContextMenuItem[] = [];

    if (!m.isCurrent) {
      items.push({
        type: "item",
        label: `Checkout ${short}`,
        onClick: () => void checkoutBranch(m.branch),
      });
    }

    items.push({
      type: "item",
      label: "Create branch here…",
      onClick: () => openCreate(m.branch),
    });

    if (!m.isRemote && !m.isCurrent && current) {
      items.push({
        type: "item",
        label: `Merge into ${current}…`,
        onClick: () => void doMerge(m.branch, current),
      });
    }

    if (!m.isRemote) {
      items.push({ type: "separator" });
      items.push({
        type: "item",
        label: `Rename ${m.branch}…`,
        disabled: busy,
        onClick: async () => {
          const next = await promptText({
            title: "Renomear branch",
            label: "Novo nome",
            defaultValue: m.branch,
            confirmLabel: "Renomear",
            validate: validateRefName,
          });
          if (!next || next === m.branch) return;
          void renameBranch(m.branch, next);
        },
      });
      items.push({
        type: "item",
        label: `Delete ${m.branch}…`,
        danger: true,
        disabled: m.isCurrent || busy,
        onClick: () => {
          if (m.isCurrent) return;
          void deleteBranch(m.branch, false);
        },
      });
    } else {
      items.push({ type: "separator" });
      items.push({
        type: "item",
        label: `Delete ${m.branch} from remote…`,
        danger: true,
        disabled: busy,
        onClick: () => void deleteRemoteBranch(m.branch),
      });
    }

    items.push({ type: "separator" });
    items.push({
      type: "item",
      label: "Copy branch name",
      onClick: () => void navigator.clipboard.writeText(m.branch),
    });

    return items;
  };

  const renderBranch = (fullName: string, label: string, isRemote: boolean, depth: number) => {
    const b = branches.find((x) => x.name === fullName);
    const isCurrent = Boolean(b?.isCurrent);
    return (
      <BranchRow
        key={fullName}
        name={fullName}
        label={label}
        depth={depth}
        isCurrent={isCurrent}
        isSelected={selectedBranchName === fullName}
        isRemote={isRemote}
        busy={busy}
        dragOver={dragOver === fullName}
        dragging={dragging === fullName}
        onSelect={() => selectBranch(fullName)}
        onCheckout={() => {
          if (!isCurrent) void checkoutBranch(fullName);
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          selectBranch(fullName);
          setMenu({
            kind: "branch",
            x: e.clientX,
            y: e.clientY,
            branch: fullName,
            isRemote,
            isCurrent,
          });
        }}
        onDragStart={isRemote ? undefined : () => setDragging(fullName)}
        onDragEnd={
          isRemote
            ? undefined
            : () => {
                setDragging(null);
                setDragOver(null);
              }
        }
        onDragOver={isRemote ? undefined : () => setDragOver(fullName)}
        onDragLeave={
          isRemote ? undefined : () => setDragOver((cur) => (cur === fullName ? null : cur))
        }
        onDrop={
          isRemote
            ? undefined
            : (source) => {
                setDragOver(null);
                setDragging(null);
                void doMerge(source, fullName);
              }
        }
      />
    );
  };

  const renderTree = (
    nodes: BranchTreeNode[],
    scope: string,
    isRemote: boolean,
    depth: number,
  ): ReactNode =>
    nodes.map((node) => {
      if (node.kind === "branch") {
        return renderBranch(node.fullName, node.label, isRemote, depth);
      }
      const key = `${scope}/${node.name}`;
      const open = !collapsed.has(key);
      return (
        <div key={key}>
          <button
            type="button"
            onClick={() => toggleFolder(key)}
            className="flex h-6 w-full items-center gap-1 text-left text-[11px] text-text-muted hover:bg-bg-secondary hover:text-text"
            style={{ paddingLeft: rowPad(depth), paddingRight: 8 }}
            title={`${node.name}/ (${node.count})`}
          >
            <Chevron open={open} />
            <IconFolder className="h-3 w-3 shrink-0 opacity-70" />
            <span className="min-w-0 flex-1 truncate font-medium">{node.name}</span>
            <span className="tabular-nums text-[9px] text-text-subtle">{node.count}</span>
          </button>
          {open && renderTree(node.children, key, isRemote, depth + 1)}
        </div>
      );
    });

  return (
    <aside
      className="flex w-[220px] shrink-0 flex-col border-r border-border bg-bg"
      onContextMenu={(e) => {
        // Empty sidebar / group chrome: offer create branch (Tauri blocks window.prompt).
        if ((e.target as HTMLElement).closest("button,[role='menuitem']")) return;
        e.preventDefault();
        e.stopPropagation();
        setMenu({
          kind: "empty",
          x: e.clientX,
          y: e.clientY,
        });
      }}
    >
      <div className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        <input
          className="h-6 min-w-0 flex-1 rounded border border-border bg-bg-secondary px-2 text-[11px] text-text-strong outline-none placeholder:text-text-subtle focus:border-primary"
          placeholder="Filter (Ctrl+Alt+F)"
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
        />
        <button
          type="button"
          className="shrink-0 rounded px-1.5 py-0.5 text-[12px] leading-none text-text-subtle hover:bg-surface hover:text-branch-current"
          title="Nova branch"
          onClick={() => {
            setCreateFrom(undefined);
            setAdding((v) => !v);
            if (adding) setNewName("");
          }}
        >
          +
        </button>
      </div>

      {adding && (
        <form
          className="flex gap-1 border-b border-border px-2 py-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            void createBranch(newName.trim(), true, createFrom);
            setNewName("");
            setCreateFrom(undefined);
            setAdding(false);
          }}
        >
          <input
            autoFocus
            className="min-w-0 flex-1 rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-[11px] outline-none focus:border-primary"
            placeholder={createFrom ? `a partir de ${createFrom}` : "feat/minha-branch"}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onBlur={() => {
              if (!newName.trim()) {
                setAdding(false);
                setCreateFrom(undefined);
              }
            }}
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="rounded bg-success px-1.5 text-[10px] font-semibold text-white disabled:opacity-40"
          >
            +
          </button>
        </form>
      )}

      <div className="min-h-0 flex-1 overflow-auto">
        <p className="px-2.5 pb-1 pt-1.5 text-[9px] leading-snug text-text-subtle">
          1 clique seleciona · 2 cliques checkout · arraste p/ merge
        </p>

        <Group
          title={t("branches.local")}
          icon={<IconLaptop className="h-3 w-3" />}
          count={local.length + (detached ? 1 : 0)}
          open={localOpen}
          onToggle={() => setLocalOpen((v) => !v)}
        >
          {detached && (
            <button
              type="button"
              onClick={focusDetachedHead}
              onDoubleClick={() =>
                void promptCreateBranch(undefined, detachedShort ? `wip-${detachedShort}` : "wip")
              }
              className={`flex h-7 w-full items-center gap-1.5 text-left text-[11px] ${
                selectedBranchName === "HEAD" || !current
                  ? "bg-[#5c4012]/80 text-warning"
                  : "text-warning hover:bg-bg-secondary"
              }`}
              style={{ paddingLeft: rowPad(0), paddingRight: 8 }}
              title="HEAD detached — 2 cliques: criar branch aqui"
            >
              <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center text-[9px]">
                ✓
              </span>
              <span className="min-w-0 flex-1 truncate font-medium">
                HEAD (detached)
                {detachedShort ? (
                  <span className="ml-1 font-mono font-normal opacity-80">@{detachedShort}</span>
                ) : null}
              </span>
            </button>
          )}
          {renderTree(localTree, "local", false, 0)}
        </Group>

        <Group
          title={t("branches.remote")}
          icon={<RemoteIcon className="h-3 w-3" />}
          count={remoteBranches.length}
          open={remoteOpen}
          onToggle={() => setRemoteOpen((v) => !v)}
          action={
            <button
              type="button"
              className="rounded px-1 text-[11px] leading-none text-text-subtle hover:bg-surface hover:text-branch-current"
              title="Adicionar remote"
              disabled={busy}
              onClick={(e) => {
                e.stopPropagation();
                void promptAddRemote();
              }}
            >
              +
            </button>
          }
        >
          {remotes.length === 0 ? (
            <div className="space-y-1 px-2.5 py-1.5 text-[10px] leading-snug text-text-subtle">
              <p>Nenhum remote no .git/config deste repo.</p>
              <p>Clique em + para adicionar um remote.</p>
            </div>
          ) : (
            remotes.map((r) => {
              const kids = remoteBranches.filter(
                (b) => b.name === r.name || b.name.startsWith(`${r.name}/`),
              );
              const tracking = kids.filter((b) => b.name !== r.name);
              const tree = buildBranchTree(tracking, `${r.name}/`);
              const remoteKey = `remote:${r.name}`;
              const remoteOpenRow = !collapsed.has(remoteKey);
              return (
                <div key={r.name}>
                  <button
                    type="button"
                    onClick={() => toggleFolder(remoteKey)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setMenu({
                        kind: "remote",
                        x: e.clientX,
                        y: e.clientY,
                        name: r.name,
                        url: r.fetchUrl ?? r.pushUrl ?? null,
                      });
                    }}
                    className="flex h-6 w-full items-center gap-1 text-left text-[11px] text-text hover:bg-bg-secondary"
                    style={{ paddingLeft: rowPad(0), paddingRight: 8 }}
                    title={`${r.name} · ${r.fetchUrl ?? r.pushUrl ?? ""}\nClique direito: gerenciar remote`}
                  >
                    <Chevron open={remoteOpenRow} />
                    <span className="min-w-0 flex-1 truncate font-medium">{r.name}</span>
                    <span className="tabular-nums text-[9px] text-text-subtle">
                      {tracking.length}
                    </span>
                  </button>
                  {remoteOpenRow &&
                    (tracking.length === 0 ? (
                      <p
                        className="py-1 text-[9px] text-text-subtle"
                        style={{ paddingLeft: rowPad(1), paddingRight: 8 }}
                      >
                        {t("branches.empty")}
                      </p>
                    ) : (
                      renderTree(tree, remoteKey, true, 1)
                    ))}
                </div>
              );
            })
          )}
        </Group>

        <Group
          title={t("branches.tags")}
          icon={<IconTag className="h-3 w-3" />}
          count={filteredTags.length}
          open={tagsOpen}
          onToggle={() => setTagsOpen((v) => !v)}
          action={
            <span className="flex items-center">
              {tags.length > 0 && defaultRemote && (
                <button
                  type="button"
                  className="rounded px-1 text-[11px] leading-none text-text-subtle hover:bg-surface hover:text-primary"
                  title={`Push de todas as tags para ${defaultRemote}`}
                  disabled={busy}
                  onClick={(e) => {
                    e.stopPropagation();
                    void pushTags({});
                  }}
                >
                  ⇡
                </button>
              )}
              <button
                type="button"
                className="rounded px-1 text-[11px] leading-none text-text-subtle hover:bg-surface hover:text-branch-current"
                title="Nova tag no HEAD"
                disabled={busy}
                onClick={(e) => {
                  e.stopPropagation();
                  openCreateTag();
                }}
              >
                +
              </button>
            </span>
          }
        >
          {filteredTags.length === 0 ? (
            <p className="px-2.5 py-1.5 text-[10px] text-text-subtle">{t("branches.emptyTags")}</p>
          ) : (
            filteredTags.map((tag) => {
              const isSelected = selectedBranchName === tag.name;
              return (
                <button
                  key={tag.name}
                  type="button"
                  onClick={() => void focusTagInGraph(tag.name)}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setMenu({
                      kind: "tag",
                      x: e.clientX,
                      y: e.clientY,
                      name: tag.name,
                    });
                  }}
                  className={`flex h-6 w-full items-center gap-1.5 text-left text-[11px] ${
                    isSelected
                      ? "bg-primary-soft/70 text-text"
                      : "text-text-muted hover:bg-bg-secondary hover:text-text"
                  }`}
                  style={{ paddingLeft: rowPad(0), paddingRight: 8 }}
                  title={tag.tipHash ? `${tag.name} @ ${tag.tipHash}` : tag.name}
                >
                  <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
                    <IconTag className="h-3 w-3 opacity-55" />
                  </span>
                  <span className="min-w-0 flex-1 truncate">{tag.name}</span>
                </button>
              );
            })
          )}
        </Group>
      </div>

      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu)} onClose={() => setMenu(null)} />
      )}
    </aside>
  );
}

const ROW_BASE = 8;
const ROW_STEP = 12;

function rowPad(depth: number): number {
  return ROW_BASE + depth * ROW_STEP;
}

function Chevron({ open }: { open: boolean }) {
  return (
    <IconChevronRight
      className={`h-4 w-4 shrink-0 text-text-muted transition-transform duration-200 ${
        open ? "rotate-90 text-text" : ""
      }`}
    />
  );
}

function IconFolder({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 7h6l2 2h10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
      <path d="M3 7V5a1 1 0 0 1 1-1h5l2 2" />
    </svg>
  );
}

function BranchRow({
  name,
  label,
  depth,
  isCurrent,
  isSelected,
  isRemote,
  busy,
  dragOver,
  dragging,
  onSelect,
  onCheckout,
  onContextMenu,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
}: {
  name: string;
  label: string;
  depth: number;
  isCurrent: boolean;
  isSelected: boolean;
  isRemote: boolean;
  busy: boolean;
  dragOver: boolean;
  dragging: boolean;
  onSelect: () => void;
  onCheckout: () => void;
  onContextMenu: (e: MouseEvent) => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  onDragOver?: () => void;
  onDragLeave?: () => void;
  onDrop?: (source: string) => void;
}) {
  return (
    <button
      type="button"
      draggable={!isRemote && !busy}
      onClick={() => {
        if (!busy) onSelect();
      }}
      onDoubleClick={() => {
        if (!busy) onCheckout();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu(e);
      }}
      onDragStart={(e) => {
        if (isRemote || busy) {
          e.preventDefault();
          return;
        }
        e.dataTransfer.setData("text/gitorade-branch", name);
        e.dataTransfer.effectAllowed = "move";
        onDragStart?.();
      }}
      onDragEnd={() => onDragEnd?.()}
      onDragOver={(e) => {
        if (isRemote || busy) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        onDragOver?.();
      }}
      onDragLeave={() => onDragLeave?.()}
      onDrop={(e) => {
        if (isRemote || busy) return;
        e.preventDefault();
        const source = e.dataTransfer.getData("text/gitorade-branch");
        if (source && source !== name) onDrop?.(source);
      }}
      title={name}
      className={`flex h-6 w-full items-center gap-1.5 text-left text-[11px] font-normal transition-colors duration-150 ${
        busy ? "cursor-wait opacity-60" : ""
      } ${
        dragOver
          ? "bg-primary-soft text-text ring-1 ring-inset ring-primary"
          : isCurrent
            ? "bg-[#1a3d2a] text-branch-current"
            : isSelected
              ? "bg-primary-soft/70 text-text"
              : dragging
                ? "opacity-40"
                : "text-text-muted hover:bg-bg-secondary hover:text-text"
      }`}
      style={{ paddingLeft: rowPad(depth), paddingRight: 8 }}
    >
      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        {isCurrent ? (
          <span className="text-[9px]">✓</span>
        ) : (
          <IconBranch className="h-3 w-3 opacity-55" />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
    </button>
  );
}

function Group({
  title,
  icon,
  count,
  open,
  onToggle,
  action,
  children,
}: {
  title: string;
  icon?: ReactNode;
  count?: number;
  open: boolean;
  onToggle: () => void;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div>
      <div className="flex w-full items-center gap-1 px-2 py-1.5">
        <button
          type="button"
          onClick={onToggle}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-[9px] font-medium tracking-[0.08em] text-text-muted hover:text-text"
        >
          <Chevron open={open} />
          {icon && <span className="inline-flex shrink-0 opacity-80">{icon}</span>}
          <span className="flex-1 text-left uppercase">{title}</span>
          {count !== undefined && <span className="tabular-nums text-primary">{count}</span>}
        </button>
        {action}
      </div>
      <div className="gk-collapse" data-open={open ? "true" : "false"}>
        <div>{children}</div>
      </div>
    </div>
  );
}
