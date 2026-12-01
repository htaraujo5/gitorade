import { create } from "zustand";
import { open } from "@tauri-apps/plugin-dialog";
import { listen } from "@tauri-apps/api/event";
import type {
  AppHealth,
  BranchInfo,
  CommitGraph,
  CommitResult,
  CommitSummary,
  CreateProfileInput,
  FileChange,
  MergePreview,
  Profile,
  RemoteInfo,
  RepoStatus,
  Repository,
  StashEntry,
  TagInfo,
} from "../lib/api";
import * as api from "../lib/api";
import { progressEventSchema } from "../lib/api";
import { tipCommitForBranch } from "../lib/branchGraph";
import { requireDangerousConfirm } from "../lib/dangerousConfirm";
import { validateRefName } from "../lib/refName";
import { usePrefsStore, type WorkspaceTabSession } from "./prefsStore";
import { confirmDialog, promptDialog, promptText } from "./dialogStore";

function validateRemoteName(value: string): string | null {
  const v = value.trim();
  if (!v) return "Informe um nome.";
  if (/[\s/]/.test(v) || v.startsWith("-")) return "Sem espaços, '/' ou '-' no início.";
  return null;
}

function validateRemoteUrl(value: string): string | null {
  const v = value.trim().toLowerCase();
  if (!v) return "Informe a URL.";
  const ok = ["https://", "http://", "ssh://", "git://", "git@"].some((p) => v.startsWith(p));
  return ok ? null : "Use https://, ssh://, git:// ou git@host:caminho.";
}

type WorkspaceTab =
  | "graph"
  | "commits"
  | "changes"
  | "branches"
  | "stash"
  | "files"
  | "hooks"
  | "insights";
type AppView =
  | "dashboard"
  | "repositories"
  | "favorites"
  | "history"
  | "credentials"
  | "ssh"
  | "settings"
  | "plugins"
  | "about";

export type CheckoutDirtyMode = "keep" | "stash" | "discard";

export type CheckoutPrompt = {
  target: string;
  changeCount: number;
};

export type MergePrompt = {
  source: string;
  target: string;
  checkoutRequired: boolean;
  changeCount: number;
  preview: MergePreview | null;
  loading: boolean;
  loadError: string | null;
};

/** GitKraken-style shell tabs (repos + Start + settings pages). */
export type ShellTabKind =
  "start" | "repo" | "settings" | "credentials" | "about" | "ssh" | "plugins";

export type ShellTab = {
  id: string;
  kind: ShellTabKind;
  repoId?: string;
  title: string;
};

export type { WorkspaceTab, AppView };

export function repositoriesForWorkspace(
  repositories: Repository[],
  workspaceProfileId: string | null,
): Repository[] {
  if (!workspaceProfileId) return repositories;
  return repositories.filter((repository) => repository.defaultProfileId === workspaceProfileId);
}

export function shellTabsForWorkspace(
  tabs: ShellTab[],
  repositories: Repository[],
  workspaceProfileId: string | null,
): ShellTab[] {
  if (!workspaceProfileId) return tabs;
  const ownedRepositoryIds = new Set(
    repositories
      .filter((repository) => repository.defaultProfileId === workspaceProfileId)
      .map((repository) => repository.id),
  );
  return tabs.filter(
    (tab) => tab.kind !== "repo" || (tab.repoId && ownedRepositoryIds.has(tab.repoId)),
  );
}

export function restoreWorkspaceTabs(
  repositories: Repository[],
  workspaceProfileId: string,
  session: WorkspaceTabSession | undefined,
): { tabs: ShellTab[]; activeRepositoryId: string | null } {
  const repositoriesById = new Map(
    repositoriesForWorkspace(repositories, workspaceProfileId).map((repository) => [
      repository.id,
      repository,
    ]),
  );
  const repoTabs = (session?.repositoryIds ?? []).flatMap((id) => {
    const repository = repositoriesById.get(id);
    return repository
      ? [{ id: tabIdFor("repo", id), kind: "repo" as const, repoId: id, title: repository.name }]
      : [];
  });
  const activeRepositoryId =
    session?.activeRepositoryId && repoTabs.some((tab) => tab.repoId === session.activeRepositoryId)
      ? session.activeRepositoryId
      : null;
  return { tabs: [{ ...START_TAB }, ...repoTabs], activeRepositoryId };
}

function persistWorkspaceTabs(
  workspaceProfileId: string | null,
  tabs: ShellTab[],
  activeTabId: string | null,
  repositories: Repository[],
): void {
  if (!workspaceProfileId) return;
  const ownedRepositoryIds = new Set(
    repositoriesForWorkspace(repositories, workspaceProfileId).map((repository) => repository.id),
  );
  const preferences = usePrefsStore.getState();
  const previous = preferences.workspaceTabSessions;
  const activeTab = tabs.find((tab) => tab.id === activeTabId);
  preferences.setPref("workspaceTabSessions", {
    ...previous,
    [workspaceProfileId]: {
      repositoryIds: tabs.flatMap((tab) =>
        tab.kind === "repo" && tab.repoId && ownedRepositoryIds.has(tab.repoId) ? [tab.repoId] : [],
      ),
      activeRepositoryId:
        activeTab?.kind === "repo" && activeTab.repoId && ownedRepositoryIds.has(activeTab.repoId)
          ? activeTab.repoId
          : null,
    },
  });
}

async function assignUnownedRepositories(
  repositories: Repository[],
  profileId: string,
): Promise<Repository[]> {
  const unowned = repositories.filter((repository) => !repository.defaultProfileId);
  if (unowned.length === 0) return repositories;

  const assigned = await Promise.all(
    unowned.map((repository) => api.setRepositoryProfile(repository.id, profileId)),
  );
  const assignedById = new Map(assigned.map((repository) => [repository.id, repository]));
  return repositories.map((repository) => assignedById.get(repository.id) ?? repository);
}

const START_TAB: ShellTab = { id: "tab-start", kind: "start", title: "Start" };

function tabIdFor(kind: ShellTabKind, repoId?: string): string {
  if (kind === "repo" && repoId) return `tab-repo-${repoId}`;
  return `tab-${kind}`;
}

function appViewForTab(tab: ShellTab): AppView {
  if (tab.kind === "repo") return "history";
  if (tab.kind === "start") return "dashboard";
  return tab.kind;
}

type SelectedFile = {
  path: string;
  staged: boolean;
};

type OperationKind = "clone" | "fetch" | "pull" | "push" | "tags" | "delete";

export type FileInspector = {
  path: string;
  /** Commit to blame at; null = working tree. */
  rev: string | null;
  mode: "history" | "blame";
};

type ActiveOperation = {
  id: string;
  kind: OperationKind;
  label: string;
  percent: number | null;
  lines: string[];
  done: boolean;
  success: boolean | null;
};

type AppState = {
  health: AppHealth | null;
  bootLoading: boolean;
  bootError: string | null;

  repositories: Repository[];
  activeRepoId: string | null;
  profiles: Profile[];
  workspaceProfileId: string | null;
  status: RepoStatus | null;
  selectedFile: SelectedFile | null;
  diffText: string;
  commitMessage: string;
  commitOverrideProfileId: string | null;
  lastCommit: CommitResult | null;

  workspaceTab: WorkspaceTab;
  appView: AppView;
  shellTabs: ShellTab[];
  activeShellTabId: string | null;
  selectedCommitHash: string | null;
  selectedCommitFile: string | null;
  commitFileContent: string;
  commitFileViewMode: "diff" | "file";
  commitFiles: { status: string; path: string }[];
  busy: boolean;
  /** Shown by BusyOverlay during local git ops (checkout, etc.). */
  busyLabel: string | null;
  openingRepoName: string | null;
  notice: string | null;
  error: string | null;

  remotes: RemoteInfo[];
  operation: ActiveOperation | null;

  graph: CommitGraph | null;
  commitQuery: string;
  commitSearchOpen: boolean;
  filteredCommits: CommitSummary[] | null;
  branches: BranchInfo[];
  tags: TagInfo[];
  stash: StashEntry[];
  branchFilter: string;
  selectedBranchName: string | null;
  checkoutPrompt: CheckoutPrompt | null;
  mergePrompt: MergePrompt | null;
  /** Right panel bottom: commit form or stash (GitKraken-style). */
  stagingPanelMode: "commit" | "stash";

  bootstrap: () => Promise<void>;
  refreshRepositories: () => Promise<void>;
  refreshProfiles: () => Promise<void>;
  setWorkspaceProfileId: (id: string) => void;
  openRepositoryDialog: () => Promise<void>;
  initRepositoryDialog: () => Promise<void>;
  cloneRepository: (url: string) => Promise<void>;
  selectRepository: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  removeRepository: (id: string) => Promise<void>;
  refreshStatus: () => Promise<void>;
  refreshRemotes: () => Promise<void>;
  refreshHistory: () => Promise<void>;
  refreshBranches: () => Promise<void>;
  refreshTags: () => Promise<void>;
  refreshStash: () => Promise<void>;
  setCommitQuery: (query: string) => void;
  setCommitSearchOpen: (open: boolean) => void;
  searchCommits: () => Promise<void>;
  clearCommitSearch: () => Promise<void>;
  setBranchFilter: (query: string) => void;
  setSelectedBranchName: (name: string | null) => void;
  focusBranchInGraph: (name: string) => Promise<void>;
  focusTagInGraph: (name: string) => Promise<void>;
  createBranch: (name: string, checkout?: boolean, startPoint?: string) => Promise<void>;
  createTag: (name: string, commit?: string, message?: string) => Promise<void>;
  deleteTag: (name: string) => Promise<void>;
  checkoutBranch: (name: string) => Promise<void>;
  checkoutCommit: (hash: string) => Promise<void>;
  confirmCheckout: (mode: CheckoutDirtyMode) => Promise<void>;
  cancelCheckoutPrompt: () => void;
  requestMerge: (source: string, target: string) => Promise<void>;
  cancelMergePrompt: () => void;
  confirmMerge: () => Promise<void>;
  renameBranch: (oldName: string, newName: string) => Promise<void>;
  deleteBranch: (name: string, force?: boolean) => Promise<void>;
  mergeBranch: (name: string) => Promise<void>;
  rebaseOnto: (upstream: string) => Promise<void>;
  cherryPick: (commit: string) => Promise<void>;
  resetToCommit: (commit: string, mode: "soft" | "mixed" | "hard") => Promise<void>;
  revertCommit: (commit: string) => Promise<void>;
  abortIntegrate: () => Promise<void>;
  continueIntegrate: () => Promise<void>;
  resolveConflict: (
    path: string,
    strategy: "ours" | "theirs" | "content",
    content?: string,
  ) => Promise<void>;
  loadConflictFile: (path: string) => Promise<string>;
  markAllConflictsResolved: () => Promise<void>;
  conflictDraft: string;
  conflictPath: string | null;
  conflictOurs: string;
  conflictTheirs: string;
  resolvedConflictPaths: string[];
  setConflictDraft: (value: string) => void;
  clearConflictView: () => void;
  terminalOpen: boolean;
  setTerminalOpen: (open: boolean) => void;
  fileInspector: FileInspector | null;
  openFileInspector: (
    path: string,
    opts?: { rev?: string | null; mode?: FileInspector["mode"] },
  ) => void;
  closeFileInspector: () => void;
  promptCreateBranch: (startPoint?: string, suggested?: string) => Promise<void>;
  promptCreateTag: (commit?: string | null) => Promise<void>;
  promptAddRemote: () => Promise<void>;
  promptEditRemote: (name: string) => Promise<void>;
  promptRenameRemote: (name: string) => Promise<void>;
  deleteRemoteBranch: (name: string) => Promise<void>;
  pushTags: (opts: { tag?: string }) => Promise<void>;
  deleteRemoteTag: (name: string) => Promise<void>;
  undoLastCommit: () => Promise<void>;
  addToGitignore: (pattern: string) => Promise<void>;
  createStash: (message?: string) => Promise<void>;
  applyStash: (selector: string, pop?: boolean) => Promise<void>;
  dropStash: (selector: string) => Promise<void>;
  addRemote: (name: string, url: string) => Promise<void>;
  removeRemote: (name: string) => Promise<void>;
  stage: (paths: string[]) => Promise<void>;
  unstage: (paths: string[]) => Promise<void>;
  discardPaths: (paths: string[]) => Promise<void>;
  discardAllChanges: () => Promise<void>;
  selectFile: (file: FileChange | null) => Promise<void>;
  setCommitMessage: (message: string) => void;
  setCommitOverrideProfileId: (id: string | null) => void;
  setWorkspaceTab: (tab: WorkspaceTab) => void;
  setStagingPanelMode: (mode: "commit" | "stash") => void;
  /** Show WIP + staging panel in stash mode (toolbar / sidebar). */
  openStagingStash: () => void;
  setAppView: (view: AppView) => void;
  openStartTab: () => void;
  openSettingsTab: () => void;
  openCredentialsTab: () => void;
  openAboutTab: () => void;
  openSshTab: () => void;
  openPluginsTab: () => void;
  activateShellTab: (id: string) => Promise<void>;
  closeShellTab: (id: string) => void;
  selectCommit: (hash: string | null) => Promise<void>;
  selectCommitFile: (path: string | null) => Promise<void>;
  setCommitFileViewMode: (mode: "diff" | "file") => void;
  navigateCommitFile: (dir: -1 | 1) => Promise<void>;
  openCommitFileInWorkingDir: () => Promise<void>;
  openWorkingFile: (path: string) => Promise<void>;
  createProfile: (input: CreateProfileInput, opts?: { stay?: boolean }) => Promise<Profile>;
  updateProfile: (input: CreateProfileInput & { id: string }) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  associateProfile: (profileId: string | null) => Promise<void>;
  commit: (opts?: { amend?: boolean }) => Promise<void>;
  fetch: (opts?: { remote?: string }) => Promise<void>;
  pull: (opts?: { rebase?: boolean }) => Promise<void>;
  push: (opts?: { setUpstream?: boolean; force?: boolean }) => Promise<void>;
  cancelOperation: () => Promise<void>;
  dismissOperation: () => void;
  clearNotice: () => void;
};

let progressListenerReady = false;
function newOperationId(): string {
  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

const NO_REMOTE_ERROR =
  "Sem remote. No painel direito (WIP), use o campo “URL do origin” e clique Add — depois tente de novo.";

/** Per-repo UI state kept while the repo tab is in the background (instant tab switching). */
const SNAPSHOT_KEYS = [
  "status",
  "remotes",
  "graph",
  "branches",
  "tags",
  "stash",
  "selectedCommitHash",
  "commitFiles",
  "selectedCommitFile",
  "commitFileContent",
  "commitFileViewMode",
  "diffText",
  "selectedFile",
  "selectedBranchName",
  "workspaceTab",
  "stagingPanelMode",
  "commitMessage",
  "commitOverrideProfileId",
  "lastCommit",
  "branchFilter",
  "conflictDraft",
  "conflictPath",
  "conflictOurs",
  "conflictTheirs",
  "resolvedConflictPaths",
] as const satisfies readonly (keyof AppState)[];

type RepoSnapshot = Pick<AppState, (typeof SNAPSHOT_KEYS)[number]>;

const repoSnapshots = new Map<string, RepoSnapshot>();

function takeSnapshot(state: AppState): RepoSnapshot {
  return Object.fromEntries(SNAPSHOT_KEYS.map((k) => [k, state[k]])) as RepoSnapshot;
}

function pushRejectedHint(message: string): string {
  const lower = message.toLowerCase();
  if (
    lower.includes("[rejected]") ||
    lower.includes("non-fast-forward") ||
    lower.includes("fetch first") ||
    lower.includes("stale info")
  ) {
    return `${message}\n\nDica: faça Pull para integrar as mudanças do remote. Se você reescreveu o histórico (amend/rebase/undo), use "Force push (with lease)" no menu do commit.`;
  }
  return message;
}

type SetState = (partial: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void;

/** Runs a streaming remote git op with the progress overlay. Returns null on failure. */
async function runRemoteOperation<T>(
  set: SetState,
  kind: OperationKind,
  label: string,
  fn: (operationId: string) => Promise<T>,
  mapError: (message: string) => string = (m) => m,
): Promise<T | null> {
  const operationId = newOperationId();
  set({
    operation: {
      id: operationId,
      kind,
      label,
      percent: null,
      lines: [],
      done: false,
      success: null,
    },
    error: null,
  });
  try {
    return await fn(operationId);
  } catch (err) {
    set({ error: mapError(errMsg(err)) });
    return null;
  }
}

async function performCheckout(
  get: () => AppState,
  set: (partial: Partial<AppState> | ((state: AppState) => Partial<AppState>)) => void,
  target: string,
  mode: CheckoutDirtyMode,
): Promise<void> {
  const id = get().activeRepoId;
  if (!id) return;
  const short = target.includes("/") ? target.replace(/^.*\//, "") : target.slice(0, 12);
  set({
    busy: true,
    busyLabel: `Checkout ${short}…`,
    error: null,
    checkoutPrompt: null,
  });
  try {
    if (mode === "stash") {
      await api.createStash(id, `gitorade: checkout → ${target}`, true);
    }
    await api.checkoutBranch(id, target, mode === "discard");
    if (mode === "stash") {
      try {
        await api.applyStash(id, "stash@{0}", true);
      } catch (err) {
        set({
          error: `Checkout ok, mas falhou ao reaplicar stash: ${errMsg(err)}`,
        });
      }
    }
    await Promise.all([
      get().refreshStatus(),
      get().refreshHistory(),
      get().refreshBranches(),
      get().refreshStash(),
    ]);

    const status = get().status;
    if (status?.headDetached) {
      const tipShort = status.headShort ?? target.slice(0, 7);
      set({
        busy: false,
        busyLabel: null,
        selectedBranchName: "HEAD",
        notice: `HEAD detached em ${tipShort}`,
      });
      const commits = get().filteredCommits ?? get().graph?.commits ?? [];
      const tip =
        commits.find(
          (c) =>
            (status.headShort &&
              (c.shortHash === status.headShort || c.hash.startsWith(status.headShort))) ||
            c.hash.startsWith(target) ||
            c.shortHash === target,
        )?.hash ?? null;
      if (tip) await get().selectCommit(tip);
    } else {
      const current = status?.branch ?? get().branches.find((b) => b.isCurrent)?.name ?? target;
      set({
        busy: false,
        busyLabel: null,
        selectedBranchName: current,
      });
      await get().focusBranchInGraph(current);
    }
  } catch (err) {
    set({ busy: false, busyLabel: null, error: errMsg(err) });
  }
}

export const useAppStore = create<AppState>((set, get) => ({
  health: null,
  bootLoading: true,
  bootError: null,
  repositories: [],
  activeRepoId: null,
  profiles: [],
  workspaceProfileId: null,
  status: null,
  selectedFile: null,
  diffText: "",
  commitMessage: "",
  commitOverrideProfileId: null,
  lastCommit: null,
  workspaceTab: "graph",
  appView: "dashboard",
  shellTabs: [START_TAB],
  activeShellTabId: START_TAB.id,
  selectedCommitHash: null,
  selectedCommitFile: null,
  commitFileContent: "",
  commitFileViewMode: "file",
  commitFiles: [],
  busy: false,
  busyLabel: null,
  openingRepoName: null,
  notice: null,
  error: null,
  remotes: [],
  operation: null,
  graph: null,
  commitQuery: "",
  commitSearchOpen: false,
  filteredCommits: null,
  branches: [],
  tags: [],
  stash: [],
  branchFilter: "",
  selectedBranchName: null,
  checkoutPrompt: null,
  mergePrompt: null,
  stagingPanelMode: "commit",
  conflictDraft: "",
  conflictPath: null,
  conflictOurs: "",
  conflictTheirs: "",
  resolvedConflictPaths: [],
  terminalOpen: false,
  fileInspector: null,

  clearNotice: () => set({ notice: null, error: null }),
  openFileInspector: (path, opts) =>
    set({
      fileInspector: {
        path,
        rev: opts?.rev ?? null,
        mode: opts?.mode ?? "history",
      },
    }),
  closeFileInspector: () => set({ fileInspector: null }),
  dismissOperation: () => set({ operation: null }),
  setCommitQuery: (query) => set({ commitQuery: query }),
  setCommitSearchOpen: (open) => set({ commitSearchOpen: open }),
  setBranchFilter: (query) => set({ branchFilter: query }),
  setSelectedBranchName: (name) => set({ selectedBranchName: name }),
  setConflictDraft: (value) => set({ conflictDraft: value }),
  setTerminalOpen: (open) => set({ terminalOpen: open }),

  focusBranchInGraph: async (name) => {
    const target = name.trim();
    if (!target) return;
    set({
      selectedBranchName: target,
      workspaceTab: "graph",
      appView: "history",
    });
    const commits = get().filteredCommits ?? get().graph?.commits ?? [];
    const tip = tipCommitForBranch(commits, target);
    if (tip) {
      await get().selectCommit(tip);
    } else {
      set({
        selectedCommitHash: null,
        commitFiles: [],
        selectedCommitFile: null,
        commitFileContent: "",
        diffText: "",
      });
    }
  },

  focusTagInGraph: async (name) => {
    const target = name.trim();
    if (!target) return;
    set({
      selectedBranchName: target,
      workspaceTab: "graph",
      appView: "history",
    });
    const commits = get().filteredCommits ?? get().graph?.commits ?? [];
    const fromGraph = tipCommitForBranch(commits, target);
    const shortTip = get().tags.find((t) => t.name === target)?.tipHash ?? null;
    const fromShort =
      shortTip &&
      commits.find((c) => c.hash.startsWith(shortTip) || c.shortHash === shortTip)?.hash;
    const tip = fromGraph ?? fromShort ?? null;
    if (tip) {
      await get().selectCommit(tip);
    } else {
      set({
        selectedCommitHash: null,
        commitFiles: [],
        selectedCommitFile: null,
        commitFileContent: "",
        diffText: "",
      });
    }
  },

  bootstrap: async () => {
    set({ bootLoading: true, bootError: null });
    if (!progressListenerReady) {
      progressListenerReady = true;
      void listen("git://progress", (event) => {
        const parsed = progressEventSchema.safeParse(event.payload);
        if (!parsed.success) return;
        const p = parsed.data;
        const current = get().operation;
        if (!current || current.id !== p.operationId) return;
        set({
          operation: {
            ...current,
            percent: p.percent ?? current.percent,
            lines:
              p.stream === "system" ? current.lines : [...current.lines.slice(-200), p.message],
            done: p.done ? true : current.done,
            success: p.success ?? current.success,
          },
        });
      });
    }
    try {
      const health = await api.getAppHealth();
      set({ health });
      await get().refreshProfiles();
      await get().refreshRepositories();
      const workspaceProfileId = get().workspaceProfileId;
      const savedSession = workspaceProfileId
        ? usePrefsStore.getState().workspaceTabSessions[workspaceProfileId]
        : undefined;
      const restored = restoreWorkspaceTabs(
        get().repositories,
        workspaceProfileId ?? "",
        savedSession,
      );
      const activeShellTabId = restored.activeRepositoryId
        ? tabIdFor("repo", restored.activeRepositoryId)
        : START_TAB.id;
      set({
        shellTabs: restored.tabs,
        activeShellTabId,
        appView: restored.activeRepositoryId ? "history" : "dashboard",
      });
      if (restored.activeRepositoryId) {
        await get().selectRepository(restored.activeRepositoryId);
      }
      set({ bootLoading: false });
    } catch (err) {
      set({ bootLoading: false, bootError: errMsg(err) });
    }
  },

  refreshRepositories: async () => {
    let repositories = await api.listRepositories();
    const workspaceProfileId = get().workspaceProfileId;
    if (workspaceProfileId) {
      repositories = await assignUnownedRepositories(repositories, workspaceProfileId);
    }
    set({ repositories });
  },

  refreshProfiles: async () => {
    const profiles = await api.listProfiles();
    const savedWorkspaceId = usePrefsStore.getState().workspaceProfileId;
    const currentWorkspaceId = get().workspaceProfileId;
    const workspaceProfileId =
      profiles.find((profile) => profile.id === savedWorkspaceId)?.id ??
      profiles.find((profile) => profile.id === currentWorkspaceId)?.id ??
      profiles[0]?.id ??
      null;
    if (workspaceProfileId !== savedWorkspaceId) {
      usePrefsStore.getState().setPref("workspaceProfileId", workspaceProfileId ?? "");
    }
    const currentCommitProfileId = get().commitOverrideProfileId;
    set({
      profiles,
      workspaceProfileId,
      commitOverrideProfileId:
        profiles.find((profile) => profile.id === currentCommitProfileId)?.id ?? workspaceProfileId,
    });
    if (workspaceProfileId && get().repositories.length > 0) {
      const repositories = await assignUnownedRepositories(get().repositories, workspaceProfileId);
      set({ repositories });
    }
  },

  setWorkspaceProfileId: (id) => {
    if (!get().profiles.some((profile) => profile.id === id)) return;
    if (get().workspaceProfileId === id) return;
    const { activeRepoId, graph, shellTabs } = get();
    if (activeRepoId && graph !== null) repoSnapshots.set(activeRepoId, takeSnapshot(get()));
    const tabs = shellTabs.some((tab) => tab.id === START_TAB.id)
      ? shellTabs
      : [{ ...START_TAB }, ...shellTabs];
    persistWorkspaceTabs(
      get().workspaceProfileId,
      tabs,
      get().activeShellTabId,
      get().repositories,
    );
    usePrefsStore.getState().setPref("workspaceProfileId", id);
    set({
      workspaceProfileId: id,
      commitOverrideProfileId: id,
      shellTabs: tabs,
      activeShellTabId: START_TAB.id,
      appView: "dashboard",
      activeRepoId: null,
      status: null,
      selectedFile: null,
      diffText: "",
      remotes: [],
      graph: null,
      filteredCommits: null,
      branches: [],
      tags: [],
      stash: [],
      selectedCommitHash: null,
      selectedCommitFile: null,
      commitFiles: [],
      commitFileContent: "",
      terminalOpen: false,
      openingRepoName: null,
    });
  },

  openRepositoryDialog: async () => {
    set({ busy: true, error: null });
    try {
      const defaultPath = usePrefsStore.getState().projectsPath || undefined;
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Abrir repositório Git",
        defaultPath,
      });
      if (!selected || Array.isArray(selected)) {
        set({ busy: false });
        return;
      }
      const repo = await api.openRepository(selected);
      await get().refreshRepositories();
      await get().selectRepository(repo.id);
      set({ busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  selectRepository: async (id) => {
    let repo = get().repositories.find((r) => r.id === id);
    const workspaceProfileId = get().workspaceProfileId;
    if (repo && workspaceProfileId && repo.defaultProfileId !== workspaceProfileId) {
      try {
        const updatedRepo = await api.setRepositoryProfile(id, workspaceProfileId);
        if (get().workspaceProfileId !== workspaceProfileId) return;
        repo = updatedRepo;
        set({
          repositories: get().repositories.map((repository) =>
            repository.id === id ? updatedRepo : repository,
          ),
        });
      } catch (err) {
        set({ error: errMsg(err) });
        return;
      }
    }
    const title = repo?.name ?? "Repository";
    const tabId = tabIdFor("repo", id);
    const tabs = [...get().shellTabs];
    const idx = tabs.findIndex((t) => t.id === tabId);
    if (idx >= 0) {
      tabs[idx] = { ...tabs[idx], title, repoId: id };
    } else {
      tabs.push({ id: tabId, kind: "repo", repoId: id, title });
    }
    persistWorkspaceTabs(workspaceProfileId, tabs, tabId, get().repositories);

    const prevId = get().activeRepoId;
    const refreshInBackground = () => {
      void Promise.all([
        get().refreshStatus(),
        get().refreshHistory(),
        get().refreshBranches(),
        get().refreshRemotes(),
        get().refreshStash(),
      ]);
    };

    // Already loaded: just navigate (no loading overlay).
    if (prevId === id && get().graph !== null) {
      set({ appView: "history", shellTabs: tabs, activeShellTabId: tabId });
      refreshInBackground();
      return;
    }

    if (prevId && prevId !== id && get().graph !== null) {
      repoSnapshots.set(prevId, takeSnapshot(get()));
    }

    // Previously opened in this session: restore instantly and refresh silently.
    const cached = repoSnapshots.get(id);
    if (cached) {
      set({
        ...cached,
        activeRepoId: id,
        appView: "history",
        shellTabs: tabs,
        activeShellTabId: tabId,
        openingRepoName: null,
        error: null,
        filteredCommits: null,
        commitQuery: "",
        commitSearchOpen: false,
        checkoutPrompt: null,
        mergePrompt: null,
        fileInspector: null,
      });
      void api.terminalKillAll();
      refreshInBackground();
      return;
    }

    set({
      openingRepoName: title,
      activeRepoId: id,
      appView: "history",
      shellTabs: tabs,
      activeShellTabId: tabId,
      selectedFile: null,
      diffText: "",
      commitMessage: "",
      lastCommit: null,
      error: null,
      workspaceTab: "graph",
      remotes: [],
      graph: null,
      filteredCommits: null,
      branches: [],
      tags: [],
      stash: [],
      commitQuery: "",
      branchFilter: "",
      selectedBranchName: null,
      selectedCommitHash: null,
      checkoutPrompt: null,
      mergePrompt: null,
      stagingPanelMode: "commit",
      commitFiles: [],
      selectedCommitFile: null,
      commitFileContent: "",
      fileInspector: null,
      commitOverrideProfileId:
        repo?.defaultProfileId ?? get().commitOverrideProfileId ?? get().profiles[0]?.id ?? null,
    });
    void api.terminalKillAll();
    try {
      // Critical path for first paint — remotes/stash can fill in after overlay closes.
      await Promise.all([get().refreshStatus(), get().refreshHistory(), get().refreshBranches()]);
      set({
        selectedCommitHash: null,
        commitFiles: [],
        terminalOpen: usePrefsStore.getState().terminalOpenByDefault ? true : get().terminalOpen,
        openingRepoName: null,
      });
      void get().refreshRemotes();
      void get().refreshStash();
    } catch (err) {
      set({ openingRepoName: null, error: errMsg(err) });
    }
  },

  initRepositoryDialog: async () => {
    set({ busy: true, error: null });
    try {
      const defaultPath = usePrefsStore.getState().projectsPath || undefined;
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Escolher pasta para inicializar repositório",
        defaultPath,
      });
      if (!selected || Array.isArray(selected)) {
        set({ busy: false });
        return;
      }
      const repo = await api.initRepository(selected);
      await get().refreshRepositories();
      await get().selectRepository(repo.id);
      set({ busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  cloneRepository: async (url) => {
    const trimmed = url.trim();
    if (!trimmed) return;
    set({ busy: true, error: null });
    try {
      const defaultPath = usePrefsStore.getState().projectsPath || undefined;
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Escolher pasta de destino do clone",
        defaultPath,
      });
      if (!selected || Array.isArray(selected)) {
        set({ busy: false });
        return;
      }
      const name = trimmed
        .replace(/\.git$/, "")
        .split(/[/\\]/)
        .filter(Boolean)
        .pop();
      const targetDir = `${selected}/${name ?? "repo"}`;
      const operationId = newOperationId();
      set({
        operation: {
          id: operationId,
          kind: "clone",
          label: `Clonando ${name ?? trimmed}`,
          percent: null,
          lines: [],
          done: false,
          success: null,
        },
      });
      const repo = await api.cloneRepository({ url: trimmed, targetDir, operationId });
      await get().refreshRepositories();
      await get().selectRepository(repo.id);
      set({ busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  toggleFavorite: async (id) => {
    const repo = get().repositories.find((r) => r.id === id);
    if (!repo) return;
    const updated = await api.setRepositoryFavorite(id, !repo.isFavorite);
    set({
      repositories: get().repositories.map((r) => (r.id === id ? updated : r)),
    });
  },

  removeRepository: async (id) => {
    await api.removeRepository(id);
    repoSnapshots.delete(id);
    const repositories = get().repositories.filter((r) => r.id !== id);
    const shellTabs = get().shellTabs.filter((tab) => tab.repoId !== id);
    set({ repositories, shellTabs });
    persistWorkspaceTabs(get().workspaceProfileId, shellTabs, get().activeShellTabId, repositories);
    if (get().activeRepoId === id) {
      const workspaceRepositories = repositoriesForWorkspace(
        repositories,
        get().workspaceProfileId,
      );
      if (workspaceRepositories[0]) {
        await get().selectRepository(workspaceRepositories[0].id);
      } else {
        const shellTabs = get().shellTabs.filter((tab) => tab.repoId !== id);
        set({
          shellTabs,
          activeShellTabId: START_TAB.id,
          appView: "dashboard",
          activeRepoId: null,
          status: null,
          diffText: "",
          selectedFile: null,
        });
      }
    }
  },

  refreshRemotes: async () => {
    const id = get().activeRepoId;
    if (!id) {
      set({ remotes: [] });
      return;
    }
    try {
      const remotes = await api.listRemotes(id);
      if (get().activeRepoId !== id) return;
      set({ remotes });
    } catch (err) {
      if (get().activeRepoId !== id) return;
      set({ remotes: [], error: `Não foi possível ler remotes: ${errMsg(err)}` });
    }
  },

  refreshHistory: async () => {
    const id = get().activeRepoId;
    if (!id) {
      set({ graph: null, filteredCommits: null });
      return;
    }
    try {
      const limit = usePrefsStore.getState().graphCommitLimit;
      const graph = await api.getCommitGraph(id, limit);
      if (get().activeRepoId !== id) return;
      set({ graph, filteredCommits: null });
    } catch (err) {
      if (get().activeRepoId !== id) return;
      set({ error: errMsg(err) });
    }
  },

  searchCommits: async () => {
    const id = get().activeRepoId;
    const query = get().commitQuery.trim();
    if (!id) return;
    if (!query) {
      set({ filteredCommits: null });
      return;
    }
    try {
      const filteredCommits = await api.searchCommits(id, query, 100);
      set({ filteredCommits, commitSearchOpen: true });
      if (filteredCommits[0]) {
        await get().selectCommit(filteredCommits[0].hash);
      }
    } catch (err) {
      set({ error: errMsg(err) });
    }
  },

  clearCommitSearch: async () => {
    set({ commitQuery: "", filteredCommits: null, commitSearchOpen: false });
    await get().refreshHistory();
  },

  refreshBranches: async () => {
    const id = get().activeRepoId;
    if (!id) {
      set({ branches: [], tags: [] });
      return;
    }
    try {
      const [branches, tags] = await Promise.all([api.listBranches(id), api.listTags(id)]);
      if (get().activeRepoId !== id) return;
      set({ branches, tags });
    } catch (err) {
      if (get().activeRepoId !== id) return;
      set({ error: errMsg(err) });
    }
  },

  refreshTags: async () => {
    const id = get().activeRepoId;
    if (!id) {
      set({ tags: [] });
      return;
    }
    try {
      const tags = await api.listTags(id);
      if (get().activeRepoId !== id) return;
      set({ tags });
    } catch {
      if (get().activeRepoId !== id) return;
      set({ tags: [] });
    }
  },

  refreshStash: async () => {
    const id = get().activeRepoId;
    if (!id) {
      set({ stash: [] });
      return;
    }
    try {
      const stash = await api.listStash(id);
      if (get().activeRepoId !== id) return;
      set({ stash });
    } catch {
      if (get().activeRepoId !== id) return;
      set({ stash: [] });
    }
  },

  createBranch: async (name, checkout = true, startPoint) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, busyLabel: `Criando branch ${name}…`, error: null });
    try {
      const branches = await api.createBranch(id, name, checkout, startPoint);
      set({ branches, busy: false, busyLabel: null, selectedBranchName: name });
      await Promise.all([get().refreshStatus(), get().refreshHistory()]);
    } catch (err) {
      set({ busy: false, busyLabel: null, error: errMsg(err) });
    }
  },

  createTag: async (name, commit, message) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const tags = await api.createTag(id, name, commit, message);
      set({ tags, busy: false, selectedBranchName: name });
      await get().refreshHistory();
      await get().focusTagInGraph(name);
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  deleteTag: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    const ok = await requireDangerousConfirm(`Excluir tag local "${name}"?`, {
      title: "Excluir tag",
      confirmLabel: "Excluir",
    });
    if (!ok) return;
    set({ busy: true, error: null });
    try {
      const tags = await api.deleteTag(id, name);
      set({
        tags,
        busy: false,
        selectedBranchName: get().selectedBranchName === name ? null : get().selectedBranchName,
      });
      await get().refreshHistory();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  resetToCommit: async (commit, mode) => {
    const id = get().activeRepoId;
    if (!id) return;
    const branch = get().status?.branch ?? get().branches.find((b) => b.isCurrent)?.name ?? "HEAD";
    const labels = {
      soft: "Soft (mantém index e working tree)",
      mixed: "Mixed (mantém working tree, limpa index)",
      hard: "Hard (DESCARTA alterações locais)",
    } as const;
    const ok = await requireDangerousConfirm(
      mode === "hard"
        ? `Reset de "${branch}" para ${commit.slice(0, 7)}?\n\nModo: ${labels[mode]}\n\nHard reset é destrutivo e não pode ser desfeito facilmente.`
        : `Reset de "${branch}" para ${commit.slice(0, 7)}?\n\nModo: ${labels[mode]}`,
      {
        title: `Reset (${mode})`,
        confirmLabel: "Reset",
        force: mode === "hard",
      },
    );
    if (!ok) return;
    set({ busy: true, error: null });
    try {
      const status = await api.resetToCommit(id, commit, mode);
      set({ status, busy: false, notice: `Reset (${mode}) para ${commit.slice(0, 7)}.` });
      await Promise.all([
        get().refreshHistory(),
        get().refreshBranches(),
        get().selectCommit(commit),
      ]);
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  revertCommit: async (commit) => {
    const id = get().activeRepoId;
    if (!id) return;
    const ok = await requireDangerousConfirm(`Criar commit de revert para ${commit.slice(0, 7)}?`, {
      title: "Revert",
      confirmLabel: "Revert",
    });
    if (!ok) return;
    set({ busy: true, error: null });
    try {
      const status = await api.revertCommit(id, commit);
      set({ status, busy: false, notice: `Revert de ${commit.slice(0, 7)} criado.` });
      await Promise.all([get().refreshHistory(), get().refreshBranches()]);
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  checkoutBranch: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    const target = name.trim();
    if (!target) return;

    const current = get().status?.branch ?? get().branches.find((b) => b.isCurrent)?.name ?? null;
    if (current === target) {
      set({ selectedBranchName: target });
      await get().focusBranchInGraph(target);
      return;
    }

    await get().refreshStatus();
    const status = get().status;
    const changeCount = (status?.staged.length ?? 0) + (status?.unstaged.length ?? 0);
    if (changeCount > 0) {
      set({ checkoutPrompt: { target, changeCount }, error: null });
      return;
    }

    await performCheckout(get, set, target, "keep");
  },

  checkoutCommit: async (hash) => {
    const id = get().activeRepoId;
    if (!id) return;
    const target = hash.trim();
    if (!target) return;

    const ok = await requireDangerousConfirm(
      `Checkout no commit ${target.slice(0, 7)}?\n\nIsso deixa o HEAD detached (fora de uma branch).`,
      { title: "Checkout de commit", confirmLabel: "Checkout" },
    );
    if (!ok) return;

    await get().refreshStatus();
    const status = get().status;
    const changeCount = (status?.staged.length ?? 0) + (status?.unstaged.length ?? 0);
    if (changeCount > 0) {
      set({ checkoutPrompt: { target, changeCount }, error: null });
      return;
    }

    await performCheckout(get, set, target, "keep");
  },

  cancelCheckoutPrompt: () => set({ checkoutPrompt: null }),

  confirmCheckout: async (mode) => {
    const prompt = get().checkoutPrompt;
    if (!prompt) return;
    const target = prompt.target;
    set({ checkoutPrompt: null });
    await performCheckout(get, set, target, mode);
  },

  requestMerge: async (source, target) => {
    const id = get().activeRepoId;
    if (!id) return;
    const src = source.trim();
    const tgt = target.trim();
    if (!src || !tgt || src === tgt) return;

    const current = get().status?.branch ?? get().branches.find((b) => b.isCurrent)?.name ?? null;
    const checkoutRequired = Boolean(current && current !== tgt);
    await get().refreshStatus();
    const status = get().status;
    const changeCount = (status?.staged.length ?? 0) + (status?.unstaged.length ?? 0);

    set({
      mergePrompt: {
        source: src,
        target: tgt,
        checkoutRequired,
        changeCount,
        preview: null,
        loading: true,
        loadError: null,
      },
      error: null,
    });

    try {
      const preview = await api.previewMerge(id, src, tgt);
      const prompt = get().mergePrompt;
      if (!prompt || prompt.source !== src || prompt.target !== tgt) return;
      set({
        mergePrompt: {
          ...prompt,
          preview,
          loading: false,
          loadError: null,
        },
      });
    } catch (err) {
      const prompt = get().mergePrompt;
      if (!prompt || prompt.source !== src || prompt.target !== tgt) return;
      set({
        mergePrompt: {
          ...prompt,
          preview: null,
          loading: false,
          loadError: errMsg(err),
        },
      });
    }
  },

  cancelMergePrompt: () => set({ mergePrompt: null }),

  confirmMerge: async () => {
    const prompt = get().mergePrompt;
    if (!prompt) return;
    const { source, target, checkoutRequired } = prompt;
    const id = get().activeRepoId;
    if (!id) return;

    set({ mergePrompt: null, busy: true, error: null });
    try {
      if (checkoutRequired) {
        const current =
          get().status?.branch ?? get().branches.find((b) => b.isCurrent)?.name ?? null;
        if (current !== target) {
          await api.checkoutBranch(id, target, false);
          await Promise.all([
            get().refreshStatus(),
            get().refreshHistory(),
            get().refreshBranches(),
          ]);
        }
      }

      const result = await api.mergeBranch(id, source);
      set({ busy: false });
      await get().refreshStatus();
      await get().refreshHistory();
      await get().refreshBranches();
      if (!result.success) {
        set({
          workspaceTab: "graph",
          selectedCommitHash: null,
          resolvedConflictPaths: [],
          conflictPath: null,
          conflictDraft: "",
          conflictOurs: "",
          conflictTheirs: "",
          error: result.message || "Merge com conflitos — resolva no painel à direita.",
        });
      }
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  renameBranch: async (oldName, newName) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const branches = await api.renameBranch(id, oldName, newName);
      set({ branches, busy: false });
      await get().refreshStatus();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  deleteBranch: async (name, force = false) => {
    const id = get().activeRepoId;
    if (!id) return;
    if (!force) {
      const ok = await requireDangerousConfirm(`Excluir a branch local "${name}"?`, {
        title: "Excluir branch",
        confirmLabel: "Excluir",
      });
      if (!ok) return;
    }
    set({ busy: true, busyLabel: `Excluindo ${name}…`, error: null });
    try {
      const branches = await api.deleteBranch(id, name, force);
      set({
        branches,
        busy: false,
        busyLabel: null,
        selectedBranchName: get().selectedBranchName === name ? null : get().selectedBranchName,
      });
      await get().refreshHistory();
    } catch (err) {
      const msg = errMsg(err);
      set({ busy: false, busyLabel: null });
      if (!force && msg.startsWith("NOT_MERGED:")) {
        const again = await confirmDialog({
          title: "Branch não mergeada",
          message: `${msg.replace(/^NOT_MERGED:\s*/, "")}\n\nExcluir mesmo assim? Esses commits podem ser perdidos.`,
          confirmLabel: "Forçar exclusão",
          danger: true,
        });
        if (again) await get().deleteBranch(name, true);
        return;
      }
      set({ error: msg });
    }
  },

  deleteRemoteBranch: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    const ok = await requireDangerousConfirm(
      `Excluir a branch "${name}" do servidor remoto?\n\nIsso afeta todos que usam esse remote.`,
      { title: "Excluir branch remota", confirmLabel: "Excluir do remote", force: true },
    );
    if (!ok) return;
    const branches = await runRemoteOperation(set, "delete", `Excluindo ${name} do remote`, (op) =>
      api.deleteRemoteBranch({
        repositoryId: id,
        operationId: op,
        name,
        profileId: get().commitOverrideProfileId,
      }),
    );
    if (!branches) return;
    set({
      branches,
      selectedBranchName: get().selectedBranchName === name ? null : get().selectedBranchName,
    });
    await get().refreshHistory();
  },

  pushTags: async ({ tag }) => {
    const id = get().activeRepoId;
    if (!id) return;
    await get().refreshRemotes();
    if (get().remotes.length === 0) {
      set({ error: NO_REMOTE_ERROR });
      return;
    }
    const remote = get().remotes.find((r) => r.name === "origin")?.name ?? get().remotes[0]?.name;
    await runRemoteOperation(
      set,
      "tags",
      tag ? `Push da tag ${tag} (${remote})` : `Push de todas as tags (${remote})`,
      (op) =>
        api.pushTags({
          repositoryId: id,
          operationId: op,
          remote,
          name: tag ?? null,
          profileId: get().commitOverrideProfileId,
        }),
    );
  },

  deleteRemoteTag: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    await get().refreshRemotes();
    const remote = get().remotes.find((r) => r.name === "origin")?.name ?? get().remotes[0]?.name;
    if (!remote) {
      set({ error: NO_REMOTE_ERROR });
      return;
    }
    const ok = await requireDangerousConfirm(
      `Excluir a tag "${name}" de ${remote}?\n\nA tag local continua existindo.`,
      { title: "Excluir tag remota", confirmLabel: "Excluir do remote", force: true },
    );
    if (!ok) return;
    await runRemoteOperation(set, "delete", `Excluindo tag ${name} de ${remote}`, (op) =>
      api.deleteRemoteTag({
        repositoryId: id,
        operationId: op,
        remote,
        name,
        profileId: get().commitOverrideProfileId,
      }),
    );
  },

  undoLastCommit: async () => {
    const id = get().activeRepoId;
    if (!id) return;
    await get().refreshStatus();
    const status = get().status;
    const pushed = Boolean(status?.upstream) && (status?.ahead ?? 0) === 0;
    const ok = await confirmDialog({
      title: "Desfazer último commit",
      message: pushed
        ? "O último commit já foi enviado ao remote. Desfazer vai exigir force push depois.\n\nAs alterações do commit voltam para a área de stage."
        : "As alterações do commit voltam para a área de stage e a mensagem volta para o campo de commit.",
      confirmLabel: "Desfazer commit",
      danger: pushed,
    });
    if (!ok) return;
    set({ busy: true, busyLabel: "Desfazendo commit…", error: null });
    try {
      const result = await api.undoLastCommit(id);
      set({
        status: result.status,
        busy: false,
        busyLabel: null,
        commitMessage: result.message.trim(),
        stagingPanelMode: "commit",
        workspaceTab: "graph",
        selectedCommitHash: null,
        commitFiles: [],
        selectedCommitFile: null,
      });
      await Promise.all([get().refreshHistory(), get().refreshBranches()]);
    } catch (err) {
      set({ busy: false, busyLabel: null, error: errMsg(err) });
    }
  },

  addToGitignore: async (pattern) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const status = await api.addToGitignore(id, pattern);
      const selected = get().selectedFile;
      const stillListed =
        selected &&
        [...status.staged, ...status.unstaged].some(
          (f) => f.path === selected.path && f.staged === selected.staged,
        );
      set({
        status,
        busy: false,
        selectedFile: stillListed ? selected : null,
        diffText: stillListed ? get().diffText : "",
      });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  promptCreateBranch: async (startPoint, suggested) => {
    const name = await promptText({
      title: "Nova branch",
      label: "Nome da branch",
      message: startPoint ? `A partir de ${startPoint.slice(0, 40)}` : "A partir do HEAD atual",
      defaultValue: suggested ?? "",
      placeholder: "feat/minha-branch",
      confirmLabel: "Criar e fazer checkout",
      validate: validateRefName,
    });
    if (!name) return;
    await get().createBranch(name, true, startPoint);
  },

  promptCreateTag: async (commit) => {
    const values = await promptDialog({
      title: "Nova tag",
      message: commit ? `No commit ${commit.slice(0, 7)}` : "No HEAD atual",
      confirmLabel: "Criar tag",
      fields: [
        {
          name: "name",
          label: "Nome da tag",
          defaultValue: "v",
          placeholder: "v1.0.0",
          required: true,
          validate: validateRefName,
        },
        {
          name: "message",
          label: "Mensagem (opcional)",
          placeholder: "Release 1.0.0",
          hint: "Com mensagem cria uma tag anotada; vazio cria uma tag leve.",
          multiline: true,
        },
      ],
    });
    if (!values) return;
    const name = values.name.trim();
    if (!name) return;
    await get().createTag(name, commit ?? undefined, values.message.trim() || undefined);
  },

  promptAddRemote: async () => {
    const hasOrigin = get().remotes.some((r) => r.name === "origin");
    const values = await promptDialog({
      title: "Adicionar remote",
      confirmLabel: "Adicionar",
      fields: [
        {
          name: "name",
          label: "Nome",
          defaultValue: hasOrigin ? "" : "origin",
          placeholder: "origin",
          required: true,
          validate: validateRemoteName,
        },
        {
          name: "url",
          label: "URL",
          placeholder: "git@github.com:usuario/repo.git",
          required: true,
          validate: validateRemoteUrl,
        },
      ],
    });
    if (!values) return;
    await get().addRemote(values.name.trim(), values.url.trim());
  },

  promptEditRemote: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    const current = get().remotes.find((r) => r.name === name);
    const url = await promptText({
      title: `Editar URL de ${name}`,
      label: "URL",
      defaultValue: current?.fetchUrl ?? current?.pushUrl ?? "",
      confirmLabel: "Salvar",
      validate: validateRemoteUrl,
    });
    if (!url) return;
    set({ busy: true, error: null });
    try {
      const remotes = await api.setRemoteUrl(id, name, url);
      set({ remotes, busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  promptRenameRemote: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    const next = await promptText({
      title: `Renomear remote ${name}`,
      label: "Novo nome",
      defaultValue: name,
      confirmLabel: "Renomear",
      validate: validateRemoteName,
    });
    if (!next || next === name) return;
    set({ busy: true, error: null });
    try {
      const remotes = await api.renameRemote(id, name, next);
      set({ remotes, busy: false });
      await get().refreshBranches();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  mergeBranch: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const result = await api.mergeBranch(id, name);
      set({
        busy: false,
        error: result.success ? null : null,
      });
      await get().refreshStatus();
      await get().refreshHistory();
      await get().refreshBranches();
      if (!result.success) {
        set({
          workspaceTab: "graph",
          selectedCommitHash: null,
          resolvedConflictPaths: [],
          conflictPath: null,
          conflictDraft: "",
          conflictOurs: "",
          conflictTheirs: "",
          error: result.message || "Merge com conflitos — resolva no painel à direita.",
        });
      }
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  rebaseOnto: async (upstream) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const result = await api.rebaseOnto(id, upstream);
      set({ busy: false });
      await get().refreshStatus();
      await get().refreshHistory();
      await get().refreshBranches();
      if (!result.success) {
        set({
          workspaceTab: "graph",
          selectedCommitHash: null,
          resolvedConflictPaths: [],
          conflictPath: null,
          conflictDraft: "",
          conflictOurs: "",
          conflictTheirs: "",
          error: result.message || "Rebase com conflitos — resolva no painel à direita.",
        });
      }
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  cherryPick: async (commit) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const result = await api.cherryPickCommit(id, commit);
      set({ busy: false });
      await get().refreshStatus();
      await get().refreshHistory();
      if (!result.success) {
        set({
          workspaceTab: "graph",
          selectedCommitHash: null,
          resolvedConflictPaths: [],
          conflictPath: null,
          conflictDraft: "",
          conflictOurs: "",
          conflictTheirs: "",
          error: result.message || "Cherry-pick com conflitos — resolva no painel à direita.",
        });
      }
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  abortIntegrate: async () => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      await api.abortIntegrate(id);
      set({
        busy: false,
        conflictDraft: "",
        conflictPath: null,
        conflictOurs: "",
        conflictTheirs: "",
        resolvedConflictPaths: [],
      });
      await get().refreshStatus();
      await get().refreshHistory();
      await get().refreshBranches();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  continueIntegrate: async () => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      await api.continueIntegrate(id);
      set({
        busy: false,
        conflictDraft: "",
        conflictPath: null,
        conflictOurs: "",
        conflictTheirs: "",
        resolvedConflictPaths: [],
      });
      await get().refreshStatus();
      await get().refreshHistory();
      await get().refreshBranches();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  resolveConflict: async (path, strategy, content) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      await api.resolveConflict(id, path, strategy, content);
      const resolved = get().resolvedConflictPaths;
      set({
        busy: false,
        conflictPath: null,
        conflictDraft: "",
        conflictOurs: "",
        conflictTheirs: "",
        resolvedConflictPaths: resolved.includes(path) ? resolved : [...resolved, path],
      });
      await get().refreshStatus();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  loadConflictFile: async (path) => {
    const id = get().activeRepoId;
    if (!id) return "";
    try {
      const sides = await api.readConflictSides(id, path);
      set({
        conflictPath: path,
        conflictDraft: sides.merged,
        conflictOurs: sides.ours,
        conflictTheirs: sides.theirs,
        selectedCommitHash: null,
        selectedFile: null,
      });
      return sides.merged;
    } catch (err) {
      try {
        const content = await api.readConflictFile(id, path);
        set({
          conflictPath: path,
          conflictDraft: content,
          conflictOurs: "",
          conflictTheirs: "",
          selectedCommitHash: null,
          selectedFile: null,
        });
        return content;
      } catch (err2) {
        set({ error: errMsg(err2 ?? err) });
        return "";
      }
    }
  },

  markAllConflictsResolved: async () => {
    const id = get().activeRepoId;
    const conflicts = get().status?.conflicts ?? [];
    if (!id || conflicts.length === 0) return;
    set({ busy: true, error: null });
    try {
      for (const path of conflicts) {
        const content = await api.readConflictFile(id, path);
        await api.resolveConflict(id, path, "content", content);
      }
      const prev = get().resolvedConflictPaths;
      set({
        busy: false,
        conflictPath: null,
        conflictDraft: "",
        conflictOurs: "",
        conflictTheirs: "",
        resolvedConflictPaths: [...new Set([...prev, ...conflicts])],
      });
      await get().refreshStatus();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  clearConflictView: () =>
    set({
      conflictPath: null,
      conflictDraft: "",
      conflictOurs: "",
      conflictTheirs: "",
    }),

  createStash: async (message) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const stash = await api.createStash(id, message, true);
      set({ stash, busy: false });
      await get().refreshStatus();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  applyStash: async (selector, pop = false) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const status = await api.applyStash(id, selector, pop);
      set({ status, busy: false });
      await get().refreshStash();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  dropStash: async (selector) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const stash = await api.dropStash(id, selector);
      set({ stash, busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  addRemote: async (name, url) => {
    const id = get().activeRepoId;
    if (!id) return;
    set({ busy: true, error: null });
    try {
      const remotes = await api.addRemote(id, name, url);
      set({ remotes, busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  removeRemote: async (name) => {
    const id = get().activeRepoId;
    if (!id) return;
    const ok = await requireDangerousConfirm(
      `Remover o remote "${name}"?\n\nAs branches remotas dele somem da lista (nada é apagado no servidor).`,
      { title: "Remover remote", confirmLabel: "Remover" },
    );
    if (!ok) return;
    set({ busy: true, error: null });
    try {
      const remotes = await api.removeRemote(id, name);
      set({ remotes, busy: false });
      await get().refreshBranches();
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  refreshStatus: async () => {
    const id = get().activeRepoId;
    if (!id) {
      set({ status: null });
      return;
    }
    try {
      const status = await api.getRepoStatus(id);
      if (get().activeRepoId !== id) return;
      set({ status });
    } catch (err) {
      if (get().activeRepoId !== id) return;
      set({ error: errMsg(err) });
    }
  },

  stage: async (paths) => {
    const id = get().activeRepoId;
    if (!id || paths.length === 0) return;
    set({ busy: true, error: null });
    try {
      const status = await api.stagePaths(id, paths);
      set({ status, busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  unstage: async (paths) => {
    const id = get().activeRepoId;
    if (!id || paths.length === 0) return;
    set({ busy: true, error: null });
    try {
      const status = await api.unstagePaths(id, paths);
      set({ status, busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  discardPaths: async (paths) => {
    const id = get().activeRepoId;
    if (!id || paths.length === 0) return;
    const label = paths.length === 1 ? paths[0] : `${paths.length} arquivos`;
    const ok = await requireDangerousConfirm(
      `Descartar alterações em ${label}?\n\nIsso não pode ser desfeito.`,
      { title: "Descartar alterações", confirmLabel: "Descartar" },
    );
    if (!ok) return;
    set({ busy: true, error: null });
    try {
      const status = await api.discardPaths(id, paths);
      const selected = get().selectedFile;
      const stillSelected = selected && paths.includes(selected.path) ? null : selected;
      set({
        status,
        busy: false,
        selectedFile: stillSelected,
        diffText: stillSelected ? get().diffText : "",
      });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  discardAllChanges: async () => {
    const id = get().activeRepoId;
    if (!id) return;
    const status = get().status;
    const count = (status?.staged.length ?? 0) + (status?.unstaged.length ?? 0);
    if (count === 0) return;
    const ok = await requireDangerousConfirm(
      `Descartar TODAS as ${count} alterações locais?\n\nArquivos modificados voltam ao último commit; arquivos novos são apagados. Não dá para desfazer.`,
      { title: "Descartar tudo", confirmLabel: "Descartar tudo", force: true },
    );
    if (!ok) return;
    set({ busy: true, error: null });
    try {
      const next = await api.discardAllChanges(id);
      set({
        status: next,
        busy: false,
        selectedFile: null,
        diffText: "",
      });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  selectFile: async (file) => {
    if (!file) {
      set({ selectedFile: null, diffText: "", workspaceTab: "graph" });
      return;
    }
    const id = get().activeRepoId;
    if (!id) return;
    set({
      selectedFile: { path: file.path, staged: file.staged },
      selectedCommitFile: null,
      commitFileContent: "",
      workspaceTab: "changes",
      busy: true,
      error: null,
    });
    try {
      const diffText = await api.getFileDiff(id, file.path, file.staged);
      set({ diffText, busy: false });
    } catch (err) {
      set({
        diffText: "",
        busy: false,
        error: errMsg(err),
      });
    }
  },

  setCommitMessage: (message) => set({ commitMessage: message }),
  setCommitOverrideProfileId: (id) => set({ commitOverrideProfileId: id }),
  setWorkspaceTab: (tab) => set({ workspaceTab: tab }),
  setStagingPanelMode: (mode) => set({ stagingPanelMode: mode }),
  openStagingStash: () => {
    set({
      workspaceTab: "graph",
      selectedCommitHash: null,
      selectedCommitFile: null,
      commitFiles: [],
      commitFileContent: "",
      stagingPanelMode: "stash",
      appView: "history",
    });
    void get().refreshStash();
  },

  openStartTab: () => {
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === START_TAB.id)) tabs.unshift({ ...START_TAB });
    set({
      shellTabs: tabs,
      activeShellTabId: START_TAB.id,
      appView: "dashboard",
    });
    persistWorkspaceTabs(get().workspaceProfileId, tabs, START_TAB.id, get().repositories);
  },

  openSettingsTab: () => {
    const id = tabIdFor("settings");
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === id)) {
      tabs.push({ id, kind: "settings", title: "Preferences" });
    }
    set({ shellTabs: tabs, activeShellTabId: id, appView: "settings" });
  },

  openCredentialsTab: () => {
    const id = tabIdFor("credentials");
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === id)) {
      tabs.push({ id, kind: "credentials", title: "Credentials" });
    }
    set({ shellTabs: tabs, activeShellTabId: id, appView: "credentials" });
  },

  openAboutTab: () => {
    const id = tabIdFor("about");
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === id)) {
      tabs.push({ id, kind: "about", title: "About" });
    }
    set({ shellTabs: tabs, activeShellTabId: id, appView: "about" });
  },

  openSshTab: () => {
    const id = tabIdFor("ssh");
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === id)) {
      tabs.push({ id, kind: "ssh", title: "SSH Keys" });
    }
    set({ shellTabs: tabs, activeShellTabId: id, appView: "ssh" });
  },

  openPluginsTab: () => {
    const id = tabIdFor("plugins");
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === id)) {
      tabs.push({ id, kind: "plugins", title: "Plugins" });
    }
    set({ shellTabs: tabs, activeShellTabId: id, appView: "plugins" });
  },

  activateShellTab: async (id) => {
    const tab = get().shellTabs.find((t) => t.id === id);
    if (!tab) return;
    if (
      tab.kind === "repo" &&
      !repositoriesForWorkspace(get().repositories, get().workspaceProfileId).some(
        (repository) => repository.id === tab.repoId,
      )
    ) {
      return;
    }
    persistWorkspaceTabs(get().workspaceProfileId, get().shellTabs, id, get().repositories);
    set({ activeShellTabId: id, appView: appViewForTab(tab) });
    if (tab.kind === "repo" && tab.repoId) {
      if (tab.repoId !== get().activeRepoId) {
        await get().selectRepository(tab.repoId);
      } else {
        set({ appView: "history", activeShellTabId: id });
      }
    }
  },

  closeShellTab: (id) => {
    const tabs = get().shellTabs;
    const idx = tabs.findIndex((t) => t.id === id);
    if (idx < 0) return;
    const currentVisibleTabs = shellTabsForWorkspace(
      tabs,
      get().repositories,
      get().workspaceProfileId,
    );
    const visibleIndex = currentVisibleTabs.findIndex((tab) => tab.id === id);
    // Always keep at least Start
    let next = tabs.filter((t) => t.id !== id);
    if (next.length === 0) next = [{ ...START_TAB }];
    if (!next.some((t) => t.kind === "start") && !next.some((t) => t.kind === "repo")) {
      next = [{ ...START_TAB }, ...next];
    }
    const wasActive = get().activeShellTabId === id;
    const closedRepoId = tabs[idx].kind === "repo" ? tabs[idx].repoId : undefined;
    set({ shellTabs: next });
    if (wasActive) {
      const visibleTabs = shellTabsForWorkspace(next, get().repositories, get().workspaceProfileId);
      const focus =
        visibleTabs[Math.min(Math.max(visibleIndex, 0), visibleTabs.length - 1)] ?? visibleTabs[0];
      if (!focus) {
        get().openStartTab();
        return;
      }
      persistWorkspaceTabs(get().workspaceProfileId, next, focus.id, get().repositories);
      void get().activateShellTab(focus.id);
    } else {
      persistWorkspaceTabs(
        get().workspaceProfileId,
        next,
        get().activeShellTabId,
        get().repositories,
      );
    }
    if (closedRepoId) repoSnapshots.delete(closedRepoId);
  },

  setAppView: (view) => {
    if (view === "dashboard") {
      get().openStartTab();
      return;
    }
    if (view === "settings") {
      get().openSettingsTab();
      return;
    }
    if (view === "credentials") {
      get().openCredentialsTab();
      return;
    }
    if (view === "about") {
      get().openAboutTab();
      return;
    }
    if (view === "ssh") {
      get().openSshTab();
      return;
    }
    if (view === "plugins") {
      get().openPluginsTab();
      return;
    }
    if (view === "history") {
      if (
        get().activeRepoId &&
        repositoriesForWorkspace(get().repositories, get().workspaceProfileId).some(
          (repository) => repository.id === get().activeRepoId,
        )
      ) {
        void get().selectRepository(get().activeRepoId!);
        return;
      }
      const first = repositoriesForWorkspace(get().repositories, get().workspaceProfileId)[0];
      if (first) {
        void get().selectRepository(first.id);
        return;
      }
      get().openStartTab();
      set({});
      return;
    }
    // repositories / favorites / ssh / plugins — open Start and set view
    const tabs = [...get().shellTabs];
    if (!tabs.some((t) => t.id === START_TAB.id)) tabs.unshift({ ...START_TAB });
    set({ shellTabs: tabs, activeShellTabId: START_TAB.id, appView: view });
  },

  selectCommit: async (hash) => {
    const id = get().activeRepoId;
    if (!hash || !id) {
      set({
        selectedCommitHash: null,
        commitFiles: [],
        selectedCommitFile: null,
        commitFileContent: "",
        diffText: "",
      });
      return;
    }
    set({
      selectedCommitHash: hash,
      selectedCommitFile: null,
      commitFileContent: "",
      selectedFile: null,
      diffText: "",
      commitFileViewMode: "file",
    });
    try {
      const commitFiles = await api.getCommitFiles(id, hash);
      if (get().activeRepoId !== id || get().selectedCommitHash !== hash) return;
      set({ commitFiles });
    } catch (err) {
      if (get().activeRepoId !== id || get().selectedCommitHash !== hash) return;
      set({ commitFiles: [], error: errMsg(err) });
    }
  },

  setCommitFileViewMode: (mode) => set({ commitFileViewMode: mode }),

  selectCommitFile: async (path) => {
    if (!path) {
      set({
        selectedCommitFile: null,
        commitFileContent: "",
        diffText: "",
        commitFileViewMode: "file",
      });
      return;
    }
    const id = get().activeRepoId;
    const hash = get().selectedCommitHash;
    if (!id || !hash) return;
    set({
      selectedCommitFile: path,
      selectedFile: null,
      busy: true,
      error: null,
      commitFileViewMode: "file",
    });
    try {
      const [diffText, content] = await Promise.all([
        api.getCommitFileDiff(id, hash, path),
        api.getFileAtCommit(id, hash, path).catch(() => ""),
      ]);
      set({ diffText, commitFileContent: content, busy: false });
    } catch (err) {
      set({
        diffText: "",
        commitFileContent: "",
        busy: false,
        error: errMsg(err),
      });
    }
  },

  navigateCommitFile: async (dir) => {
    const files = get().commitFiles;
    const current = get().selectedCommitFile;
    if (files.length === 0) return;
    const idx = current ? files.findIndex((f) => f.path === current) : -1;
    const next = Math.min(files.length - 1, Math.max(0, (idx < 0 ? 0 : idx) + dir));
    const target = files[next];
    if (target && target.path !== current) {
      await get().selectCommitFile(target.path);
    }
  },

  openCommitFileInWorkingDir: async () => {
    const path = get().selectedCommitFile;
    if (path) await get().openWorkingFile(path);
  },

  openWorkingFile: async (path) => {
    const repoId = get().activeRepoId;
    const repo = get().repositories.find((r) => r.id === repoId);
    if (!path || !repo) return;
    const { isSafeRepoRelativePath } = await import("../lib/pathGuard");
    if (!isSafeRepoRelativePath(path)) {
      set({ error: "Caminho de arquivo inválido." });
      return;
    }
    try {
      const { openPath } = await import("@tauri-apps/plugin-opener");
      const sep = repo.path.includes("\\") ? "\\" : "/";
      const full = `${repo.path.replace(/[\\/]$/, "")}${sep}${path.replace(/\//g, sep)}`;
      await openPath(full);
    } catch (err) {
      set({ error: errMsg(err) });
    }
  },

  createProfile: async (input, opts) => {
    set({ busy: true, error: null });
    try {
      const profile = await api.createProfile(input);
      await get().refreshProfiles();
      set({ busy: false });
      if (!opts?.stay) get().openCredentialsTab();
      return profile;
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
      throw err;
    }
  },

  updateProfile: async (input) => {
    set({ busy: true, error: null });
    try {
      await api.updateProfile(input);
      await get().refreshProfiles();
      set({ busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
      throw err;
    }
  },

  deleteProfile: async (id) => {
    set({ busy: true, error: null });
    try {
      await api.deleteProfile(id);
      await get().refreshProfiles();
      await get().refreshRepositories();
      set({ busy: false });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  associateProfile: async (profileId) => {
    const repoId = get().activeRepoId;
    if (!repoId) return;
    set({ busy: true, error: null });
    try {
      const updated = await api.setRepositoryProfile(repoId, profileId);
      set({
        repositories: get().repositories.map((r) => (r.id === repoId ? updated : r)),
        commitOverrideProfileId: profileId,
        busy: false,
      });
    } catch (err) {
      set({ busy: false, error: errMsg(err) });
    }
  },

  commit: async (opts) => {
    const repoId = get().activeRepoId;
    const message = get().commitMessage;
    const amend = Boolean(opts?.amend);
    if (!repoId) return;

    const profiles = get().profiles;
    const overrideId = get().commitOverrideProfileId;
    const repo = get().repositories.find((r) => r.id === repoId);
    const profile =
      profiles.find((p) => p.id === overrideId) ??
      (repo?.defaultProfileId ? profiles.find((p) => p.id === repo.defaultProfileId) : undefined) ??
      repo?.activeProfile ??
      profiles[0] ??
      null;

    if (!profile) {
      set({
        error: "Selecione um perfil no menu do canto superior direito antes do commit.",
      });
      return;
    }

    // Keep UI selection in sync with what we commit
    if (get().commitOverrideProfileId !== profile.id) {
      set({ commitOverrideProfileId: profile.id });
    }

    if (amend) {
      const status = get().status;
      const pushed = Boolean(status?.upstream) && (status?.ahead ?? 0) === 0;
      if (pushed) {
        const ok = await confirmDialog({
          title: "Amend de commit já enviado",
          message:
            "O último commit já está no remote. Depois do amend será preciso usar Force push (with lease).",
          confirmLabel: "Fazer amend",
          danger: true,
        });
        if (!ok) return;
      }
    }

    set({ busy: true, busyLabel: amend ? "Amend…" : null, error: null });
    try {
      const result = await api.commitChanges({
        repositoryId: repoId,
        message,
        profileId: profile.id,
        authorName: profile.name,
        authorEmail: profile.email,
        amend,
      });
      set({
        busy: false,
        busyLabel: null,
        commitMessage: "",
        lastCommit: result,
      });
      await Promise.all([get().refreshStatus(), get().refreshHistory(), get().refreshBranches()]);
      set({ selectedFile: null, diffText: "" });
    } catch (err) {
      set({ busy: false, busyLabel: null, error: errMsg(err) });
    }
  },

  fetch: async (opts) => {
    const id = get().activeRepoId;
    if (!id) return;
    await get().refreshRemotes();
    if (get().remotes.length === 0) {
      set({
        error: NO_REMOTE_ERROR,
        workspaceTab: "graph",
        selectedCommitHash: null,
      });
      return;
    }
    const remote =
      (opts?.remote && get().remotes.find((r) => r.name === opts.remote)?.name) ||
      get().remotes.find((r) => r.name === "origin")?.name ||
      get().remotes[0]?.name;
    const operationId = newOperationId();
    set({
      operation: {
        id: operationId,
        kind: "fetch",
        label: `Fetch (${remote})`,
        percent: null,
        lines: [],
        done: false,
        success: null,
      },
      error: null,
    });
    try {
      const status = await api.fetchRemote({
        repositoryId: id,
        operationId,
        remote,
        profileId: get().commitOverrideProfileId,
      });
      set({ status });
      await Promise.all([
        get().refreshRepositories(),
        get().refreshBranches(),
        get().refreshHistory(),
      ]);
    } catch (err) {
      set({ error: errMsg(err) });
    }
  },

  pull: async (opts) => {
    const id = get().activeRepoId;
    if (!id) return;
    await get().refreshRemotes();
    if (get().remotes.length === 0) {
      set({
        error: NO_REMOTE_ERROR,
        workspaceTab: "graph",
        selectedCommitHash: null,
      });
      return;
    }
    const remote = get().remotes.find((r) => r.name === "origin")?.name ?? get().remotes[0]?.name;
    const branch = get().status?.branch ?? null;
    const rebase = Boolean(opts?.rebase);
    const operationId = newOperationId();
    set({
      operation: {
        id: operationId,
        kind: "pull",
        label: rebase
          ? `Pull --rebase (${remote}${branch ? `/${branch}` : ""})`
          : `Pull (${remote}${branch ? `/${branch}` : ""})`,
        percent: null,
        lines: [],
        done: false,
        success: null,
      },
      error: null,
    });
    try {
      const status = await api.pullRemote({
        repositoryId: id,
        operationId,
        remote,
        branch,
        rebase,
        profileId: get().commitOverrideProfileId,
      });
      set({ status });
      await Promise.all([get().refreshStatus(), get().refreshHistory(), get().refreshBranches()]);
    } catch (err) {
      set({ error: errMsg(err) });
    }
  },

  push: async (opts) => {
    const id = get().activeRepoId;
    if (!id) return;
    await get().refreshRemotes();
    if (get().remotes.length === 0) {
      set({
        error: NO_REMOTE_ERROR,
        workspaceTab: "graph",
        selectedCommitHash: null,
      });
      return;
    }
    const repo = get().repositories.find((r) => r.id === id);
    const branch = get().status?.branch ?? repo?.branch ?? null;
    const remote = get().remotes.find((r) => r.name === "origin")?.name ?? get().remotes[0]?.name;
    const setUpstream = opts?.setUpstream ?? true;
    const force = Boolean(opts?.force);
    if (force) {
      const ok = await requireDangerousConfirm(
        `Force push de "${branch ?? "HEAD"}" para ${remote}?\n\n--force-with-lease só sobrescreve o remote se ninguém tiver enviado commits novos desde o seu último fetch.`,
        { title: "Force push", confirmLabel: "Force push", force: true },
      );
      if (!ok) return;
    }
    const target = `${remote}${branch ? `/${branch}` : ""}`;
    const label = force
      ? `Force push (${target})`
      : setUpstream
        ? `Push -u (${target})`
        : `Push (${target})`;
    const result = await runRemoteOperation(
      set,
      "push",
      label,
      (operationId) =>
        api.pushRemote({
          repositoryId: id,
          operationId,
          remote,
          branch,
          setUpstream,
          force,
          profileId: get().commitOverrideProfileId,
        }),
      pushRejectedHint,
    );
    if (result === null) return;
    await Promise.all([
      get().refreshRepositories(),
      get().refreshBranches(),
      get().refreshStatus(),
      get().refreshHistory(),
    ]);
  },

  cancelOperation: async () => {
    const op = get().operation;
    if (!op || op.done) return;
    try {
      await api.cancelOperation(op.id);
      set({});
    } catch (err) {
      set({ error: errMsg(err) });
    }
  },
}));
