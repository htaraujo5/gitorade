import type { ReactNode } from "react";
import { shellTabsForWorkspace, useAppStore, type ShellTab } from "../../stores/appStore";
import {
  IconBranch,
  IconClose,
  IconDashboard,
  IconKey,
  IconPlus,
  IconRepos,
  IconPlugins,
  IconSettings,
} from "../Icons";
import { ProfileMenu } from "./ProfileMenu";

/** Tab strip under the title bar — clean, no extra icon clutter on the left. */
export function TabBar() {
  const {
    shellTabs,
    activeShellTabId,
    repositories,
    workspaceProfileId,
    activateShellTab,
    closeShellTab,
    openStartTab,
    openSettingsTab,
    openRepositoryDialog,
  } = useAppStore();
  const visibleTabs = shellTabsForWorkspace(shellTabs, repositories, workspaceProfileId);

  return (
    <div className="flex h-8 shrink-0 items-stretch border-b border-border bg-bg-deep">
      <div className="flex min-w-0 flex-1 items-stretch overflow-x-auto pl-1">
        {visibleTabs.map((tab) => (
          <ShellTabChip
            key={tab.id}
            tab={tab}
            active={tab.id === activeShellTabId}
            onActivate={() => void activateShellTab(tab.id)}
            onClose={() => closeShellTab(tab.id)}
          />
        ))}
        <button
          type="button"
          title="Nova aba / Start"
          className="flex w-7 shrink-0 items-center justify-center text-text-subtle hover:bg-bg-secondary hover:text-text"
          onClick={() => openStartTab()}
        >
          <IconPlus className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 border-l border-border px-1">
        <IconBtn title="Abrir repositório" onClick={() => void openRepositoryDialog()}>
          <IconRepos className="h-3.5 w-3.5" />
        </IconBtn>
        <IconBtn title="Preferências" onClick={() => openSettingsTab()}>
          <IconSettings className="h-3.5 w-3.5" />
        </IconBtn>
        <ProfileMenu />
      </div>
    </div>
  );
}

function ShellTabChip({
  tab,
  active,
  onActivate,
  onClose,
}: {
  tab: ShellTab;
  active: boolean;
  onActivate: () => void;
  onClose: () => void;
}) {
  return (
    <div
      className={`group flex max-w-[180px] items-stretch transition-colors duration-150 ${
        active
          ? "border-b-2 border-primary bg-bg-secondary text-text-strong"
          : "border-b-2 border-transparent text-text-muted hover:bg-bg hover:text-text"
      }`}
    >
      <button
        type="button"
        onClick={onActivate}
        className="flex min-w-0 flex-1 items-center gap-1.5 px-2.5 text-left"
      >
        <TabIcon kind={tab.kind} />
        <span className="min-w-0 truncate text-[11px] font-normal">{tab.title}</span>
      </button>
      <button
        type="button"
        title="Fechar aba"
        className={`flex w-6 shrink-0 items-center justify-center opacity-0 group-hover:opacity-100 ${
          active ? "opacity-70 hover:text-white" : "hover:text-text-strong"
        }`}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <IconClose className="h-3 w-3" />
      </button>
    </div>
  );
}

function TabIcon({ kind }: { kind: ShellTab["kind"] }) {
  if (kind === "repo") return <IconBranch className="h-3 w-3 text-branch-current" />;
  if (kind === "settings") return <IconSettings className="h-3 w-3" />;
  if (kind === "start") return <IconDashboard className="h-3 w-3" />;
  if (kind === "ssh") return <IconKey className="h-3 w-3" />;
  if (kind === "plugins") return <IconPlugins className="h-3 w-3" />;
  return <IconRepos className="h-3 w-3" />;
}

function IconBtn({
  children,
  title,
  onClick,
}: {
  children: ReactNode;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="rounded p-1.5 text-text-muted hover:bg-surface hover:text-text-strong"
    >
      {children}
    </button>
  );
}
