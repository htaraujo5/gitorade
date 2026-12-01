import type { ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import { usePrefsStore } from "../../stores/prefsStore";
import { useT } from "../../i18n";
import { GraphView } from "../history/GraphView";
import { BranchesView } from "../history/BranchesView";
import { FilesView } from "../files/FilesView";
import { DiffViewer } from "../diff/DiffViewer";
import { CommitFileView } from "../diff/CommitFileView";
import { MergeConflictView } from "../diff/MergeConflictView";
import { BranchSidebar } from "./BranchSidebar";
import { StagingPanel } from "./StagingPanel";
import { ConflictSidePanel } from "./ConflictSidePanel";
import { CommitDetailsPanel } from "./CommitDetailsPanel";
import { ConflictBanner } from "../ConflictBanner";
import { TerminalPanel } from "../TerminalPanel";
import { GitHooksPanel } from "../plugins/GitHooksPanel";
import { RepoInsightsPanel } from "../plugins/RepoInsightsPanel";

/**
 * GitKraken-inspired workspace:
 * [branches] | [graph / conflict-editor / commit-file / wd-diff + terminal] | [staging / conflict / details]
 */
export function MainWorkspace() {
  const t = useT();
  const {
    workspaceTab,
    setWorkspaceTab,
    activeRepoId,
    repositories,
    selectedCommitHash,
    selectedCommitFile,
    selectedFile,
    diffText,
    status,
    selectFile,
    terminalOpen,
    conflictPath,
  } = useAppStore();

  const repo = repositories.find((r) => r.id === activeRepoId);
  const enableTerminal = usePrefsStore((s) => s.enableTerminal);
  if (!repo) {
    return (
      <div className="flex flex-1 items-center justify-center p-8 text-sm text-text-muted">
        {t("ws.selectRepo")}
      </div>
    );
  }

  const hasIntegrate = Boolean(status?.inProgress) || (status?.conflicts?.length ?? 0) > 0;
  const showConflictEditor = Boolean(conflictPath);
  const showCommitFile = Boolean(selectedCommitHash && selectedCommitFile);
  const showWdFile =
    Boolean(selectedFile) &&
    selectedCommitHash === null &&
    (workspaceTab === "graph" || workspaceTab === "changes");

  let center: ReactNode;
  if (workspaceTab === "branches") center = <BranchesView />;
  else if (workspaceTab === "files") center = <FilesView />;
  else if (workspaceTab === "hooks") center = <GitHooksPanel />;
  else if (workspaceTab === "insights") center = <RepoInsightsPanel />;
  else if (showCommitFile) center = <CommitFileView />;
  else if (workspaceTab === "changes" || showWdFile) {
    center = (
      <div className="flex min-h-0 flex-1 flex-col bg-bg">
        <div className="flex items-center gap-2 border-b border-border bg-bg-secondary px-3 py-1.5 text-[11px]">
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => void selectFile(null)}
          >
            ← Graph
          </button>
          <span className="truncate text-text-subtle">
            {selectedFile ? selectedFile.path : "Diff"}
          </span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-2 p-2">
          <DiffViewer
            selectedFile={selectedFile}
            diffText={diffText}
            stagedCount={status?.staged.length ?? 0}
            unstagedCount={status?.unstaged.length ?? 0}
          />
        </div>
      </div>
    );
  } else {
    center = <GraphView />;
  }

  let right: ReactNode;
  if (hasIntegrate) right = <ConflictSidePanel />;
  else if (selectedCommitHash) right = <CommitDetailsPanel />;
  else right = <StagingPanel />;

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-bg">
      {!showConflictEditor && (
        <div className="shrink-0 px-2 pt-1 empty:hidden">
          <ConflictBanner />
        </div>
      )}

      {(workspaceTab === "branches" || workspaceTab === "files") && !showConflictEditor && (
        <div className="flex items-center gap-2 border-b border-border bg-bg-secondary px-3 py-1.5 text-[11px]">
          <button
            type="button"
            className="text-primary hover:underline"
            onClick={() => setWorkspaceTab("graph")}
          >
            ← Graph
          </button>
          <span className="text-text-muted">
            {workspaceTab === "branches" ? "Branches" : "Files"}
          </span>
        </div>
      )}

      {showConflictEditor ? (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <MergeConflictView />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1">
          <BranchSidebar />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">{center}</div>
            {terminalOpen && enableTerminal && <TerminalPanel />}
          </div>
          {right}
        </div>
      )}
    </section>
  );
}
