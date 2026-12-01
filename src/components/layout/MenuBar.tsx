import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import { usePrefsStore } from "../../stores/prefsStore";
import { useUpdateStore } from "../../stores/updateStore";
import { useT } from "../../i18n";

type MenuDef = {
  id: string;
  label: string;
  items: (
    | {
        label: string;
        shortcut?: string;
        action?: () => void;
        danger?: boolean;
        disabled?: boolean;
        separator?: false;
      }
    | { separator: true; label: string }
  )[];
};

/** Native-app style menu bar (Arquivo / Editar / Exibir / Ajuda). */
export function MenuBar({ embedded = false }: { embedded?: boolean }) {
  const {
    openRepositoryDialog,
    initRepositoryDialog,
    openStartTab,
    openSettingsTab,
    openCredentialsTab,
    openAboutTab,
    setTerminalOpen,
    terminalOpen,
    commit,
    fetch,
    pull,
    push,
    setCommitSearchOpen,
    activeRepoId,
    busy,
    undoLastCommit,
    pushTags,
    promptCreateBranch,
    promptCreateTag,
    promptAddRemote,
  } = useAppStore();
  const checkForUpdates = useUpdateStore((s) => s.checkNow);
  const enableTerminal = usePrefsStore((s) => s.enableTerminal);
  const t = useT();

  const [openId, setOpenId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const hasRepo = Boolean(activeRepoId);

  useEffect(() => {
    if (!openId) return;
    const onDoc = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpenId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenId(null);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [openId]);

  const menus: MenuDef[] = [
    {
      id: "file",
      label: t("menu.file"),
      items: [
        {
          label: t("menu.openRepo"),
          shortcut: "Ctrl+P",
          action: () => void openRepositoryDialog(),
        },
        {
          label: t("menu.newRepo"),
          action: () => void initRepositoryDialog(),
        },
        {
          label: t("menu.start"),
          action: () => openStartTab(),
        },
        {
          label: t("menu.credentials"),
          action: () => openCredentialsTab(),
        },
        {
          label: t("menu.preferences"),
          action: () => openSettingsTab(),
        },
      ],
    },
    {
      id: "edit",
      label: t("menu.edit"),
      items: [
        {
          label: t("menu.searchCommits"),
          disabled: !hasRepo,
          action: () => setCommitSearchOpen(true),
        },
        {
          label: t("menu.commit"),
          shortcut: "Ctrl+Enter",
          disabled: !hasRepo || busy,
          action: () => void commit(),
        },
      ],
    },
    {
      id: "view",
      label: t("menu.view"),
      items: [
        {
          label: terminalOpen ? t("menu.hideTerminal") : t("menu.showTerminal"),
          shortcut: "Ctrl+`",
          disabled: !hasRepo || !enableTerminal,
          action: () => setTerminalOpen(!terminalOpen),
        },
        {
          label: t("header.fetch"),
          disabled: !hasRepo || busy,
          action: () => void fetch(),
        },
        {
          label: t("header.pull"),
          disabled: !hasRepo || busy,
          action: () => void pull(),
        },
        {
          label: t("header.push"),
          disabled: !hasRepo || busy,
          action: () => void push(),
        },
      ],
    },
    {
      id: "git",
      label: t("menu.git"),
      items: [
        {
          label: t("menu.newBranch"),
          disabled: !hasRepo || busy,
          action: () => void promptCreateBranch(),
        },
        {
          label: t("menu.newTag"),
          disabled: !hasRepo || busy,
          action: () => void promptCreateTag(),
        },
        { separator: true, label: "sep-commit" },
        {
          label: t("menu.undoCommit"),
          disabled: !hasRepo || busy,
          action: () => void undoLastCommit(),
        },
        { separator: true, label: "sep-remote" },
        {
          label: t("menu.forcePush"),
          danger: true,
          disabled: !hasRepo || busy,
          action: () => void push({ setUpstream: false, force: true }),
        },
        {
          label: t("menu.pushTags"),
          disabled: !hasRepo || busy,
          action: () => void pushTags({}),
        },
        {
          label: t("menu.addRemote"),
          disabled: !hasRepo || busy,
          action: () => void promptAddRemote(),
        },
      ],
    },
    {
      id: "help",
      label: t("menu.help"),
      items: [
        {
          label: t("menu.checkUpdates"),
          action: () => void checkForUpdates(),
        },
        {
          label: t("menu.about"),
          action: () => openAboutTab(),
        },
      ],
    },
  ];

  return (
    <div
      ref={rootRef}
      className={
        embedded
          ? "relative z-[45] flex h-full items-center gap-0.5 px-0.5"
          : "relative z-[45] flex h-6 shrink-0 items-center border-b border-border bg-bg-deep px-1"
      }
      role="menubar"
    >
      {menus.map((menu) => (
        <MenuButton
          key={menu.id}
          label={menu.label}
          open={openId === menu.id}
          onOpen={() => setOpenId(menu.id)}
          onHoverOpen={() => {
            if (openId) setOpenId(menu.id);
          }}
          onClose={() => setOpenId(null)}
          items={menu.items}
        />
      ))}
    </div>
  );
}

function MenuButton({
  label,
  open,
  onOpen,
  onHoverOpen,
  onClose,
  items,
}: {
  label: string;
  open: boolean;
  onOpen: () => void;
  onHoverOpen: () => void;
  onClose: () => void;
  items: MenuDef["items"];
}) {
  return (
    <div className="relative">
      <button
        type="button"
        role="menuitem"
        aria-haspopup="true"
        aria-expanded={open}
        className={`rounded px-2 py-0.5 text-[11px] leading-none ${
          open
            ? "bg-surface-hover text-text-strong"
            : "text-text-muted hover:bg-surface hover:text-text-strong"
        }`}
        onClick={() => (open ? onClose() : onOpen())}
        onMouseEnter={onHoverOpen}
      >
        {label}
      </button>
      {open && (
        <div
          role="menu"
          className="absolute left-0 top-full z-50 min-w-[220px] overflow-hidden rounded-md border border-border-strong bg-surface py-1 shadow-2xl shadow-black/50"
        >
          {items.map((item) =>
            item.separator ? (
              <div key={item.label} className="my-1 border-t border-border-strong" />
            ) : (
              <button
                key={item.label}
                type="button"
                role="menuitem"
                disabled={item.disabled}
                className={`flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-[11px] disabled:opacity-35 ${
                  item.danger
                    ? "text-danger hover:bg-[#3a2228]"
                    : "text-text hover:bg-surface-hover"
                }`}
                onClick={() => {
                  if (item.disabled) return;
                  item.action?.();
                  onClose();
                }}
              >
                <span>{item.label}</span>
                {item.shortcut && (
                  <span className="text-[10px] text-text-subtle">{item.shortcut}</span>
                )}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

export function MenuBarSpacer({ children }: { children?: ReactNode }) {
  return children ?? null;
}
