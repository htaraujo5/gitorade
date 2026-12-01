import { invoke } from "@tauri-apps/api/core";
import { z } from "zod";

const gitPrerequisiteSchema = z.object({
  available: z.boolean(),
  version: z.string().nullable().optional(),
  path: z.string().nullable().optional(),
  message: z.string(),
});

export const appHealthSchema = z.object({
  appVersion: z.string(),
  git: gitPrerequisiteSchema,
  databaseReady: z.boolean(),
});

export const profileSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  sshKeyPath: z.string().nullable().optional(),
  provider: z.string().nullable().optional(),
  avatarData: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const repositorySchema = z.object({
  id: z.string(),
  name: z.string(),
  path: z.string(),
  defaultProfileId: z.string().nullable().optional(),
  isFavorite: z.boolean(),
  lastOpenedAt: z.string().nullable().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
  branch: z.string().nullable().optional(),
  activeProfile: profileSchema.nullable().optional(),
});

export const fileChangeSchema = z.object({
  path: z.string(),
  status: z.string(),
  staged: z.boolean(),
});

export const repoStatusSchema = z.object({
  branch: z.string().nullable().optional(),
  staged: z.array(fileChangeSchema),
  unstaged: z.array(fileChangeSchema),
  upstream: z.string().nullable().optional(),
  ahead: z.number().optional().default(0),
  behind: z.number().optional().default(0),
  headDetached: z.boolean().optional().default(false),
  headShort: z.string().nullable().optional(),
  inProgress: z.string().nullable().optional(),
  conflicts: z.array(z.string()).optional().default([]),
});

export const integrateStateSchema = z.object({
  kind: z.string().nullable().optional(),
  conflicts: z.array(z.string()),
});

export const conflictFileSidesSchema = z.object({
  path: z.string(),
  ours: z.string(),
  theirs: z.string(),
  merged: z.string(),
});

export const integrateResultSchema = z.object({
  success: z.boolean(),
  message: z.string(),
  state: integrateStateSchema,
});

export const commitResultSchema = z.object({
  hash: z.string(),
  message: z.string(),
  authorName: z.string(),
  authorEmail: z.string(),
});

export const remoteInfoSchema = z.object({
  name: z.string(),
  fetchUrl: z.string().nullable().optional(),
  pushUrl: z.string().nullable().optional(),
});

export const progressEventSchema = z.object({
  operationId: z.string(),
  stream: z.string(),
  message: z.string(),
  percent: z.number().nullable().optional(),
  done: z.boolean(),
  success: z.boolean().nullable().optional(),
});

export const commitSummarySchema = z.object({
  hash: z.string(),
  shortHash: z.string(),
  parents: z.array(z.string()),
  subject: z.string(),
  authorName: z.string(),
  authorEmail: z.string(),
  authoredAt: z.string(),
  refs: z.array(z.string()),
  lane: z.number(),
});

export const graphEdgeSchema = z.object({
  fromHash: z.string(),
  toHash: z.string(),
  fromLane: z.number(),
  toLane: z.number(),
});

export const commitGraphSchema = z.object({
  commits: z.array(commitSummarySchema),
  edges: z.array(graphEdgeSchema),
});

export const branchInfoSchema = z.object({
  name: z.string(),
  isRemote: z.boolean(),
  isCurrent: z.boolean(),
  isHead: z.boolean(),
  upstream: z.string().nullable().optional(),
  ahead: z.number().nullable().optional(),
  behind: z.number().nullable().optional(),
  tipHash: z.string().nullable().optional(),
});

export const tagInfoSchema = z.object({
  name: z.string(),
  tipHash: z.string().nullable().optional(),
});

export const stashEntrySchema = z.object({
  index: z.number(),
  selector: z.string(),
  message: z.string(),
  authoredAt: z.string().nullable().optional(),
});

export const upstreamStatusSchema = z.object({
  branch: z.string().nullable().optional(),
  upstream: z.string().nullable().optional(),
  ahead: z.number(),
  behind: z.number(),
});

export type AppHealth = z.infer<typeof appHealthSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type Repository = z.infer<typeof repositorySchema>;
export type FileChange = z.infer<typeof fileChangeSchema>;
export type RepoStatus = z.infer<typeof repoStatusSchema>;
export type CommitResult = z.infer<typeof commitResultSchema>;
export type RemoteInfo = z.infer<typeof remoteInfoSchema>;
export type ProgressEvent = z.infer<typeof progressEventSchema>;
export type CommitSummary = z.infer<typeof commitSummarySchema>;
export type CommitGraph = z.infer<typeof commitGraphSchema>;
export type BranchInfo = z.infer<typeof branchInfoSchema>;
export type TagInfo = z.infer<typeof tagInfoSchema>;
export type StashEntry = z.infer<typeof stashEntrySchema>;
export type UpstreamStatus = z.infer<typeof upstreamStatusSchema>;

export type CreateProfileInput = {
  name: string;
  email: string;
  sshKeyPath?: string | null;
  provider?: string | null;
  avatarData?: string | null;
};

export async function getAppHealth(): Promise<AppHealth> {
  return appHealthSchema.parse(await invoke("get_app_health"));
}

export async function listProfiles(): Promise<Profile[]> {
  return z.array(profileSchema).parse(await invoke("list_profiles"));
}

/** Private key paths under ~/.ssh discovered by the backend (works even when the OS dialog hides dotfolders). */
export async function listSshKeys(): Promise<string[]> {
  return z.array(z.string()).parse(await invoke("list_ssh_keys"));
}

/** Preferred start folder for the SSH key picker (`~/.ssh` when available). */
export async function sshKeysDir(): Promise<string | null> {
  return z
    .string()
    .nullable()
    .parse(await invoke("ssh_keys_dir"));
}

export async function createProfile(input: CreateProfileInput): Promise<Profile> {
  return profileSchema.parse(await invoke("create_profile", { input }));
}

export async function updateProfile(input: CreateProfileInput & { id: string }): Promise<Profile> {
  return profileSchema.parse(await invoke("update_profile", { input }));
}

export async function deleteProfile(id: string): Promise<void> {
  await invoke("delete_profile", { id });
}

export async function listRepositories(): Promise<Repository[]> {
  return z.array(repositorySchema).parse(await invoke("list_repositories"));
}

export async function openRepository(path: string): Promise<Repository> {
  return repositorySchema.parse(await invoke("open_repository", { path }));
}

export async function setRepositoryFavorite(id: string, isFavorite: boolean): Promise<Repository> {
  return repositorySchema.parse(await invoke("set_repository_favorite", { id, isFavorite }));
}

export async function setRepositoryProfile(
  repositoryId: string,
  profileId: string | null,
): Promise<Repository> {
  return repositorySchema.parse(
    await invoke("set_repository_profile", { repositoryId, profileId }),
  );
}

export async function removeRepository(id: string): Promise<void> {
  await invoke("remove_repository", { id });
}

export async function getRepoStatus(repositoryId: string): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("get_repo_status", { repositoryId }));
}

export async function stagePaths(repositoryId: string, paths: string[]): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("stage_paths", { repositoryId, paths }));
}

export async function unstagePaths(repositoryId: string, paths: string[]): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("unstage_paths", { repositoryId, paths }));
}

export async function discardPaths(repositoryId: string, paths: string[]): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("discard_paths", { repositoryId, paths }));
}

export async function discardAllChanges(repositoryId: string): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("discard_all_changes", { repositoryId }));
}

export async function getFileDiff(
  repositoryId: string,
  path: string,
  staged: boolean,
): Promise<string> {
  return z.string().parse(await invoke("get_file_diff", { repositoryId, path, staged }));
}

export async function commitChanges(input: {
  repositoryId: string;
  message: string;
  profileId?: string | null;
  authorName?: string | null;
  authorEmail?: string | null;
  amend?: boolean;
}): Promise<CommitResult> {
  return commitResultSchema.parse(await invoke("commit_changes", { input }));
}

export const undoCommitResultSchema = z.object({
  message: z.string(),
  status: repoStatusSchema,
});

export type UndoCommitResult = z.infer<typeof undoCommitResultSchema>;

export async function undoLastCommit(repositoryId: string): Promise<UndoCommitResult> {
  return undoCommitResultSchema.parse(await invoke("undo_last_commit", { repositoryId }));
}

export async function getHeadMessage(repositoryId: string): Promise<string> {
  return z.string().parse(await invoke("get_head_message", { repositoryId }));
}

export async function addToGitignore(repositoryId: string, pattern: string): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("add_to_gitignore", { repositoryId, pattern }));
}

export const blameLineSchema = z.object({
  line: z.number(),
  hash: z.string(),
  shortHash: z.string(),
  authorName: z.string(),
  authorEmail: z.string(),
  authoredAt: z.string(),
  summary: z.string(),
  content: z.string(),
});

export type BlameLine = z.infer<typeof blameLineSchema>;

export async function getFileBlame(
  repositoryId: string,
  path: string,
  rev?: string | null,
): Promise<BlameLine[]> {
  return z
    .array(blameLineSchema)
    .parse(await invoke("get_file_blame", { repositoryId, path, rev: rev ?? null }));
}

export const fileHistoryEntrySchema = z.object({
  hash: z.string(),
  shortHash: z.string(),
  authorName: z.string(),
  authorEmail: z.string(),
  authoredAt: z.string(),
  subject: z.string(),
  path: z.string(),
  status: z.string(),
});

export type FileHistoryEntry = z.infer<typeof fileHistoryEntrySchema>;

export async function getFileHistory(
  repositoryId: string,
  path: string,
  limit = 200,
): Promise<FileHistoryEntry[]> {
  return z
    .array(fileHistoryEntrySchema)
    .parse(await invoke("get_file_history", { repositoryId, path, limit }));
}

export async function initRepository(path: string, bare = false): Promise<Repository> {
  return repositorySchema.parse(await invoke("init_repository", { path, bare }));
}

export async function listRemotes(repositoryId: string): Promise<RemoteInfo[]> {
  return z.array(remoteInfoSchema).parse(await invoke("list_remotes", { repositoryId }));
}

export async function addRemote(
  repositoryId: string,
  name: string,
  url: string,
): Promise<RemoteInfo[]> {
  return z.array(remoteInfoSchema).parse(await invoke("add_remote", { repositoryId, name, url }));
}

export async function removeRemote(repositoryId: string, name: string): Promise<RemoteInfo[]> {
  return z.array(remoteInfoSchema).parse(await invoke("remove_remote", { repositoryId, name }));
}

export async function renameRemote(
  repositoryId: string,
  oldName: string,
  newName: string,
): Promise<RemoteInfo[]> {
  return z
    .array(remoteInfoSchema)
    .parse(await invoke("rename_remote", { repositoryId, oldName, newName }));
}

export async function setRemoteUrl(
  repositoryId: string,
  name: string,
  url: string,
): Promise<RemoteInfo[]> {
  return z
    .array(remoteInfoSchema)
    .parse(await invoke("set_remote_url", { repositoryId, name, url }));
}

export async function cancelOperation(operationId: string): Promise<void> {
  await invoke("cancel_operation", { operationId });
}

export async function cloneRepository(input: {
  url: string;
  targetDir: string;
  operationId: string;
}): Promise<Repository> {
  return repositorySchema.parse(await invoke("clone_repository", { input }));
}

export type SyncInput = {
  repositoryId: string;
  operationId: string;
  remote?: string | null;
  branch?: string | null;
  setUpstream?: boolean;
  rebase?: boolean;
  force?: boolean;
  profileId?: string | null;
};

export type RemoteRefInput = {
  repositoryId: string;
  operationId: string;
  remote?: string | null;
  name?: string | null;
  profileId?: string | null;
};

export async function pushTags(input: RemoteRefInput): Promise<string> {
  return z.string().parse(await invoke("push_tags", { input }));
}

export async function deleteRemoteBranch(input: RemoteRefInput): Promise<BranchInfo[]> {
  return z.array(branchInfoSchema).parse(await invoke("delete_remote_branch", { input }));
}

export async function deleteRemoteTag(input: RemoteRefInput): Promise<string> {
  return z.string().parse(await invoke("delete_remote_tag", { input }));
}

export const updateInfoSchema = z.object({
  currentVersion: z.string(),
  latestVersion: z.string(),
  available: z.boolean(),
  notes: z.string(),
  releaseUrl: z.string(),
  publishedAt: z.string().nullable().optional(),
  assetName: z.string().nullable().optional(),
  assetUrl: z.string().nullable().optional(),
  assetSize: z.number().nullable().optional(),
  managedBy: z.string().nullable().optional(),
});

export type UpdateInfo = z.infer<typeof updateInfoSchema>;

export const updateProgressSchema = z.object({
  downloaded: z.number(),
  total: z.number().nullable().optional(),
  stage: z.enum(["download", "install"]),
});

export type UpdateProgress = z.infer<typeof updateProgressSchema>;

export async function checkForUpdate(): Promise<UpdateInfo> {
  return updateInfoSchema.parse(await invoke("check_for_update"));
}

/** Resolves to "restart" | "exit" | "manual". */
export async function installUpdate(): Promise<string> {
  return z.string().parse(await invoke("install_update"));
}

/** Snap installs: opens Gitorade in the App Center (or its Snap Store page). */
export async function openUpdateStore(): Promise<void> {
  await invoke("open_update_store");
}

export async function relaunchApp(): Promise<void> {
  await invoke("relaunch_app");
}

export async function exitApp(): Promise<void> {
  await invoke("exit_app");
}

export async function fetchRemote(input: SyncInput): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("fetch_remote", { input }));
}

export async function pullRemote(input: SyncInput): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("pull_remote", { input }));
}

export async function pushRemote(input: SyncInput): Promise<string> {
  return z.string().parse(await invoke("push_remote", { input }));
}

export type SshAskpassRequest = {
  requestId: string;
  prompt: string;
};

export async function respondSshAskpass(input: {
  requestId: string;
  passphrase?: string | null;
  cancelled?: boolean;
}): Promise<void> {
  await invoke("respond_ssh_askpass", {
    requestId: input.requestId,
    passphrase: input.cancelled ? null : (input.passphrase ?? null),
    cancelled: input.cancelled ?? false,
  });
}

export async function getCommitGraph(repositoryId: string, limit = 120): Promise<CommitGraph> {
  return commitGraphSchema.parse(await invoke("get_commit_graph", { repositoryId, limit }));
}

export async function searchCommits(
  repositoryId: string,
  query: string,
  limit = 80,
): Promise<CommitSummary[]> {
  return z
    .array(commitSummarySchema)
    .parse(await invoke("search_commits", { repositoryId, query, limit }));
}

export const commitFileChangeSchema = z.object({
  path: z.string(),
  status: z.string(),
});

export type CommitFileChange = z.infer<typeof commitFileChangeSchema>;

export async function getCommitFiles(
  repositoryId: string,
  hash: string,
): Promise<CommitFileChange[]> {
  return z
    .array(commitFileChangeSchema)
    .parse(await invoke("get_commit_files", { repositoryId, hash }));
}

export async function getCommitFileDiff(
  repositoryId: string,
  hash: string,
  path: string,
): Promise<string> {
  return z.string().parse(await invoke("get_commit_file_diff", { repositoryId, hash, path }));
}

export async function getFileAtCommit(
  repositoryId: string,
  hash: string,
  path: string,
): Promise<string> {
  return z.string().parse(await invoke("get_file_at_commit", { repositoryId, hash, path }));
}

export async function listBranches(repositoryId: string): Promise<BranchInfo[]> {
  return z.array(branchInfoSchema).parse(await invoke("list_branches", { repositoryId }));
}

export async function listTags(repositoryId: string): Promise<TagInfo[]> {
  return z.array(tagInfoSchema).parse(await invoke("list_tags", { repositoryId }));
}

export async function createTag(
  repositoryId: string,
  name: string,
  commit?: string | null,
  message?: string | null,
): Promise<TagInfo[]> {
  return z.array(tagInfoSchema).parse(
    await invoke("create_tag", {
      repositoryId,
      name,
      commit: commit ?? null,
      message: message ?? null,
    }),
  );
}

export async function deleteTag(repositoryId: string, name: string): Promise<TagInfo[]> {
  return z.array(tagInfoSchema).parse(await invoke("delete_tag", { repositoryId, name }));
}

export async function createBranch(
  repositoryId: string,
  name: string,
  checkout = true,
  startPoint?: string | null,
): Promise<BranchInfo[]> {
  return z.array(branchInfoSchema).parse(
    await invoke("create_branch", {
      repositoryId,
      name,
      checkout,
      startPoint: startPoint ?? null,
    }),
  );
}

export async function resetToCommit(
  repositoryId: string,
  commit: string,
  mode: "soft" | "mixed" | "hard",
): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("reset_to_commit", { repositoryId, commit, mode }));
}

export async function revertCommit(repositoryId: string, commit: string): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("revert_commit", { repositoryId, commit }));
}

export async function checkoutBranch(
  repositoryId: string,
  name: string,
  force = false,
): Promise<BranchInfo[]> {
  return z
    .array(branchInfoSchema)
    .parse(await invoke("checkout_branch", { repositoryId, name, force }));
}

export async function renameBranch(
  repositoryId: string,
  oldName: string,
  newName: string,
): Promise<BranchInfo[]> {
  return z
    .array(branchInfoSchema)
    .parse(await invoke("rename_branch", { repositoryId, oldName, newName }));
}

export async function deleteBranch(
  repositoryId: string,
  name: string,
  force = false,
): Promise<BranchInfo[]> {
  return z
    .array(branchInfoSchema)
    .parse(await invoke("delete_branch", { repositoryId, name, force }));
}

export async function getUpstreamStatus(repositoryId: string): Promise<UpstreamStatus> {
  return upstreamStatusSchema.parse(await invoke("get_upstream_status", { repositoryId }));
}

export async function listStash(repositoryId: string): Promise<StashEntry[]> {
  return z.array(stashEntrySchema).parse(await invoke("list_stash", { repositoryId }));
}

export async function createStash(
  repositoryId: string,
  message?: string,
  includeUntracked = true,
): Promise<StashEntry[]> {
  return z.array(stashEntrySchema).parse(
    await invoke("create_stash", {
      repositoryId,
      message: message ?? null,
      includeUntracked,
    }),
  );
}

export async function applyStash(
  repositoryId: string,
  selector: string,
  pop = false,
): Promise<RepoStatus> {
  return repoStatusSchema.parse(await invoke("apply_stash", { repositoryId, selector, pop }));
}

export async function dropStash(repositoryId: string, selector: string): Promise<StashEntry[]> {
  return z.array(stashEntrySchema).parse(await invoke("drop_stash", { repositoryId, selector }));
}

export type IntegrateState = z.infer<typeof integrateStateSchema>;
export type IntegrateResult = z.infer<typeof integrateResultSchema>;

export const mergePreviewCommitSchema = z.object({
  hash: z.string(),
  shortHash: z.string(),
  subject: z.string(),
  authorName: z.string(),
  authoredAt: z.string(),
});

export const mergePreviewSchema = z.object({
  source: z.string(),
  target: z.string(),
  mergeBase: z.string().nullable().optional(),
  mergeBaseShort: z.string().nullable().optional(),
  commits: z.array(mergePreviewCommitSchema),
  commitCount: z.number(),
  hasMoreCommits: z.boolean(),
  files: z.array(commitFileChangeSchema),
  fileCount: z.number(),
  insertions: z.number(),
  deletions: z.number(),
  alreadyUpToDate: z.boolean(),
  canFastForward: z.boolean(),
});

export type MergePreviewCommit = z.infer<typeof mergePreviewCommitSchema>;
export type MergePreview = z.infer<typeof mergePreviewSchema>;

export async function previewMerge(
  repositoryId: string,
  source: string,
  target: string,
): Promise<MergePreview> {
  return mergePreviewSchema.parse(await invoke("preview_merge", { repositoryId, source, target }));
}

export async function mergeBranch(repositoryId: string, branch: string): Promise<IntegrateResult> {
  return integrateResultSchema.parse(await invoke("merge_branch", { repositoryId, branch }));
}

export async function cherryPickCommit(
  repositoryId: string,
  commit: string,
): Promise<IntegrateResult> {
  return integrateResultSchema.parse(await invoke("cherry_pick_commit", { repositoryId, commit }));
}

export async function rebaseOnto(repositoryId: string, upstream: string): Promise<IntegrateResult> {
  return integrateResultSchema.parse(await invoke("rebase_onto", { repositoryId, upstream }));
}

export async function abortIntegrate(repositoryId: string): Promise<IntegrateState> {
  return integrateStateSchema.parse(await invoke("abort_integrate", { repositoryId }));
}

export async function continueIntegrate(repositoryId: string): Promise<IntegrateResult> {
  return integrateResultSchema.parse(await invoke("continue_integrate", { repositoryId }));
}

export async function resolveConflict(
  repositoryId: string,
  path: string,
  strategy: "ours" | "theirs" | "content",
  content?: string,
): Promise<IntegrateState> {
  return integrateStateSchema.parse(
    await invoke("resolve_conflict", {
      repositoryId,
      path,
      strategy,
      content: content ?? null,
    }),
  );
}

export async function readConflictFile(repositoryId: string, path: string): Promise<string> {
  return z.string().parse(await invoke("read_conflict_file", { repositoryId, path }));
}

export type ConflictFileSides = z.infer<typeof conflictFileSidesSchema>;

export async function readConflictSides(
  repositoryId: string,
  path: string,
): Promise<ConflictFileSides> {
  return conflictFileSidesSchema.parse(await invoke("read_conflict_sides", { repositoryId, path }));
}

export async function listRepoFiles(repositoryId: string): Promise<string[]> {
  return z.array(z.string()).parse(await invoke("list_repo_files", { repositoryId }));
}

export async function terminalCreate(
  repositoryId: string | null,
  cols: number,
  rows: number,
): Promise<string> {
  return z.string().parse(
    await invoke("terminal_create", {
      repositoryId,
      cols,
      rows,
    }),
  );
}

export async function terminalWrite(sessionId: string, data: string): Promise<void> {
  await invoke("terminal_write", { sessionId, data });
}

export async function terminalResize(sessionId: string, cols: number, rows: number): Promise<void> {
  await invoke("terminal_resize", { sessionId, cols, rows });
}

export async function terminalKill(sessionId: string): Promise<void> {
  await invoke("terminal_kill", { sessionId });
}

export async function terminalSetEnabled(enabled: boolean): Promise<void> {
  await invoke("terminal_set_enabled", { enabled });
}

export async function terminalKillAll(): Promise<void> {
  await invoke("terminal_kill_all");
}

// ---------- Plugins & Git Hooks ----------

const pluginManifestSchema = z.object({
  id: z.string(),
  name: z.string(),
  version: z.string(),
  description: z.string().default(""),
  author: z.string().default(""),
  minAppVersion: z.string().nullable().optional(),
  permissions: z.array(z.string()).default([]),
  contributes: z.unknown().default({}),
});

const installedPluginInfoSchema = z.object({
  manifest: pluginManifestSchema,
  path: z.string(),
});

const pluginStateRecordSchema = z.object({
  pluginId: z.string(),
  enabled: z.boolean(),
  configJson: z.string(),
  grantedPermissionsJson: z.string(),
  updatedAt: z.string(),
});

const gitHookEntrySchema = z.object({
  name: z.string(),
  exists: z.boolean(),
  enabled: z.boolean(),
  content: z.string(),
});

export type InstalledPluginInfo = z.infer<typeof installedPluginInfoSchema>;
export type PluginStateRecord = z.infer<typeof pluginStateRecordSchema>;
export type GitHookEntry = z.infer<typeof gitHookEntrySchema>;

export async function listPlugins(): Promise<[InstalledPluginInfo[], PluginStateRecord[]]> {
  return z
    .tuple([z.array(installedPluginInfoSchema), z.array(pluginStateRecordSchema)])
    .parse(await invoke("list_plugins"));
}

export async function setPluginEnabled(pluginId: string, enabled: boolean): Promise<void> {
  await invoke("set_plugin_enabled", { pluginId, enabled });
}

export async function setPluginConfig(pluginId: string, configJson: string): Promise<void> {
  await invoke("set_plugin_config", { pluginId, configJson });
}

export async function installPluginFolder(sourceFolder: string): Promise<InstalledPluginInfo> {
  return installedPluginInfoSchema.parse(await invoke("install_plugin_folder", { sourceFolder }));
}

export async function uninstallPlugin(pluginId: string): Promise<void> {
  await invoke("uninstall_plugin", { pluginId });
}

export async function pluginsDir(): Promise<string> {
  return z.string().parse(await invoke("plugins_dir"));
}

export async function listGitHooks(repositoryId: string): Promise<GitHookEntry[]> {
  return z.array(gitHookEntrySchema).parse(await invoke("list_git_hooks", { repositoryId }));
}

export async function saveGitHook(
  repositoryId: string,
  hookName: string,
  content: string,
  enabled: boolean,
): Promise<GitHookEntry> {
  return gitHookEntrySchema.parse(
    await invoke("save_git_hook", { repositoryId, hookName, content, enabled }),
  );
}

export async function deleteGitHook(repositoryId: string, hookName: string): Promise<void> {
  await invoke("delete_git_hook", { repositoryId, hookName });
}

export type AiRequestConfig = {
  provider: string;
  apiKey: string;
  model: string;
  baseUrl: string;
  language: string;
  conventionalCommits: boolean;
};

const aiCommitSuggestionSchema = z.object({
  summary: z.string(),
  description: z.string(),
});

const contributorStatSchema = z.object({
  name: z.string(),
  email: z.string(),
  commits: z.number(),
});

const repoInsightsSchema = z.object({
  totalCommits: z.number(),
  contributors: z.array(contributorStatSchema),
  weekdayCounts: z.array(z.number()),
  hourCounts: z.array(z.number()),
  firstCommitAt: z.string().nullable(),
  lastCommitAt: z.string().nullable(),
});

export type AiCommitSuggestion = z.infer<typeof aiCommitSuggestionSchema>;
export type RepoInsights = z.infer<typeof repoInsightsSchema>;

export async function aiGenerateCommitMessage(
  repositoryId: string,
  config: AiRequestConfig,
): Promise<AiCommitSuggestion> {
  return aiCommitSuggestionSchema.parse(
    await invoke("ai_generate_commit_message", { repositoryId, config }),
  );
}

export async function aiAnalyzeCommit(
  repositoryId: string,
  commitHash: string,
  config: AiRequestConfig,
): Promise<string> {
  return z.string().parse(await invoke("ai_analyze_commit", { repositoryId, commitHash, config }));
}

export async function aiAnalyzeDiff(
  filePath: string | null,
  diffText: string,
  config: AiRequestConfig,
): Promise<string> {
  return z.string().parse(await invoke("ai_analyze_diff", { filePath, diffText, config }));
}

export async function getRepoInsights(repositoryId: string, limit = 500): Promise<RepoInsights> {
  return repoInsightsSchema.parse(await invoke("get_repo_insights", { repositoryId, limit }));
}
