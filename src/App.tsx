import { useEffect, useState, type ReactNode } from "react";
import { RepoToolbar } from "./components/layout/Header";
import { MainWorkspace } from "./components/layout/MainWorkspace";
import { Sidebar } from "./components/layout/Sidebar";
import { Dashboard } from "./components/dashboard/Dashboard";
import { CredentialsPage } from "./components/pages/CredentialsPage";
import { RepoListPage } from "./components/pages/AppPages";
import { AboutPage, PluginsPage, SettingsPage, SshKeysPage } from "./components/pages/SettingsPage";
import { OperationOverlay } from "./components/OperationOverlay";
import { BusyOverlay } from "./components/BusyOverlay";
import { useAppStore } from "./stores/appStore";
import { usePrefsStore } from "./stores/prefsStore";
import { useT } from "./i18n";
import { OpeningRepoOverlay } from "./components/OpeningRepoOverlay";
import { AppChrome } from "./components/layout/AppChrome";
import { IconTerminal } from "./components/Icons";
import { WelcomeSetup } from "./components/WelcomeSetup";
import { BootSplash } from "./components/BootSplash";
import { AlertModal } from "./components/AlertModal";
import { FeedbackModal } from "./components/FeedbackModal";
import { CheckoutBranchModal } from "./components/CheckoutBranchModal";
import { MergeInsightModal } from "./components/MergeInsightModal";
import { DialogHost } from "./components/DialogHost";
import { FileInspectorModal } from "./components/FileInspectorModal";
import { UpdateBanner } from "./components/UpdateBanner";
import { UpdateModal } from "./components/UpdateModal";
import { UPDATE_CHECK_INTERVAL_MS, useUpdateStore } from "./stores/updateStore";
import { applyMainWindow, applySetupWindow, applySplashWindow } from "./lib/windowLayout";
import { applyPlatformDataset, isMacOS } from "./lib/platform";
import { useNativeAppMenu } from "./lib/nativeMenu";
import { useThemeSync } from "./themes/useActiveTheme";
import { usePluginStore } from "./stores/pluginStore";

function App() {
  const t = useT();
  const language = usePrefsStore((s) => s.language);
  const bootstrap = useAppStore((s) => s.bootstrap);
  const bootLoading = useAppStore((s) => s.bootLoading);
  const bootError = useAppStore((s) => s.bootError);
  const profiles = useAppStore((s) => s.profiles);
  const activeRepoId = useAppStore((s) => s.activeRepoId);
  const refreshStatus = useAppStore((s) => s.refreshStatus);
  const commit = useAppStore((s) => s.commit);
  const openRepositoryDialog = useAppStore((s) => s.openRepositoryDialog);
  const appView = useAppStore((s) => s.appView);
  const shellTabs = useAppStore((s) => s.shellTabs);
  const activeShellTabId = useAppStore((s) => s.activeShellTabId);
  const notice = useAppStore((s) => s.notice);
  const error = useAppStore((s) => s.error);
  const clearNotice = useAppStore((s) => s.clearNotice);
  const health = useAppStore((s) => s.health);
  const terminalOpen = useAppStore((s) => s.terminalOpen);
  const setTerminalOpen = useAppStore((s) => s.setTerminalOpen);
  const status = useAppStore((s) => s.status);
  const remotes = useAppStore((s) => s.remotes);
  const repositories = useAppStore((s) => s.repositories);
  const openingRepoName = useAppStore((s) => s.openingRepoName);
  const statusPollSeconds = usePrefsStore((s) => s.statusPollSeconds);
  const onboardingComplete = usePrefsStore((s) => s.onboardingComplete);
  const enableTerminal = usePrefsStore((s) => s.enableTerminal);
  const setPref = usePrefsStore((s) => s.setPref);

  const [prefsReady, setPrefsReady] = useState(() => usePrefsStore.persist.hasHydrated());
  const [setupDone, setSetupDone] = useState(false);
  const [splashProgress, setSplashProgress] = useState(0.15);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  useNativeAppMenu(isMacOS());
  useThemeSync();

  useEffect(() => {
    applyPlatformDataset();
  }, []);

  useEffect(() => {
    document.documentElement.lang = language === "en" ? "en" : "pt-BR";
  }, [language]);

  useEffect(() => {
    const unsub = usePrefsStore.persist.onFinishHydration(() => {
      setPrefsReady(true);
    });
    if (usePrefsStore.persist.hasHydrated()) setPrefsReady(true);
    return unsub;
  }, []);

  useEffect(() => {
    void applySplashWindow();
  }, []);

  useEffect(() => {
    if (!prefsReady) return;
    void bootstrap();
    void usePluginStore.getState().loadPlugins();
  }, [prefsReady, bootstrap]);

  useEffect(() => {
    if (!prefsReady) return;
    const enabled = usePrefsStore.getState().enableTerminal;
    void import("./lib/api").then((api) => api.terminalSetEnabled(enabled));
    if (!enabled) setTerminalOpen(false);
  }, [prefsReady, setTerminalOpen]);

  useEffect(() => {
    if (!prefsReady || bootLoading) return;
    if (!onboardingComplete && profiles.length > 0) {
      setPref("onboardingComplete", true);
    }
  }, [prefsReady, bootLoading, onboardingComplete, profiles.length, setPref]);

  const booting = !prefsReady || bootLoading;

  useEffect(() => {
    if (!booting) return;
    setSplashProgress(0.2);
    const t1 = window.setTimeout(() => setSplashProgress(0.55), 280);
    const t2 = window.setTimeout(() => setSplashProgress(0.82), 700);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [booting]);

  const needsOnboarding =
    prefsReady &&
    !bootLoading &&
    !bootError &&
    !onboardingComplete &&
    profiles.length === 0 &&
    !setupDone;

  useEffect(() => {
    if (booting) {
      void applySplashWindow();
      return;
    }
    if (needsOnboarding) {
      void applySetupWindow();
    } else if (!bootError) {
      void applyMainWindow();
    }
  }, [booting, needsOnboarding, bootError]);

  useEffect(() => {
    if (booting || needsOnboarding || bootError) return;
    const check = () => void useUpdateStore.getState().checkInBackground();
    const first = window.setTimeout(check, 4000);
    const periodic = window.setInterval(check, UPDATE_CHECK_INTERVAL_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(periodic);
    };
  }, [booting, needsOnboarding, bootError]);

  useEffect(() => {
    if (!activeRepoId || needsOnboarding || booting) return;
    const ms = Math.max(2, statusPollSeconds) * 1000;
    const timer = window.setInterval(() => {
      void refreshStatus();
    }, ms);
    return () => window.clearInterval(timer);
  }, [activeRepoId, refreshStatus, statusPollSeconds, needsOnboarding, booting]);

  useEffect(() => {
    if (needsOnboarding || booting) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        void openRepositoryDialog();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        if (!usePrefsStore.getState().enableTerminal) return;
        e.preventDefault();
        setTerminalOpen(!terminalOpen);
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        void commit();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [commit, openRepositoryDialog, setTerminalOpen, terminalOpen, needsOnboarding, booting]);

  // Desktop app: block the WebView/browser native context menu, but don't
  // capture-phase-stop custom app menus (branches, graph, etc.).
  useEffect(() => {
    const blockNativeMenu = (e: Event) => {
      e.preventDefault();
    };
    document.addEventListener("contextmenu", blockNativeMenu);
    return () => document.removeEventListener("contextmenu", blockNativeMenu);
  }, []);

  if (booting) {
    return (
      <BootSplash
        message={prefsReady ? t("boot.loading") : t("boot.starting")}
        progress={splashProgress}
      />
    );
  }

  if (bootError) {
    return (
      <div className="flex h-full min-h-0 flex-col items-center justify-center gap-3 bg-bg-deep px-8 text-center">
        <p className="text-[14px] text-text-strong">{t("boot.failed")}</p>
        <p className="max-w-md text-[12px] text-danger">{bootError}</p>
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <WelcomeSetup
        onComplete={() => {
          setSetupDone(true);
        }}
      />
    );
  }

  const activeTab = shellTabs.find((t) => t.id === activeShellTabId) ?? shellTabs[0] ?? null;
  const inRepo = activeTab?.kind === "repo" && Boolean(activeRepoId);
  const repo = repositories.find((r) => r.id === activeRepoId);
  const showSidebar =
    activeTab?.kind === "start" || appView === "repositories" || appView === "favorites";

  let main: ReactNode = null;
  if (appView === "dashboard") main = <Dashboard />;
  else if (appView === "repositories") main = <RepoListPage mode="all" />;
  else if (appView === "favorites") main = <RepoListPage mode="favorites" />;
  else if (appView === "history") main = <MainWorkspace />;
  else if (appView === "credentials") main = <CredentialsPage />;
  else if (appView === "ssh") main = <SshKeysPage />;
  else if (appView === "settings") main = <SettingsPage />;
  else if (appView === "plugins") main = <PluginsPage />;
  else if (appView === "about") main = <AboutPage />;

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-bg">
      <AppChrome onFeedback={() => setFeedbackOpen(true)} />
      {inRepo && <RepoToolbar />}
      <div className="flex min-h-0 flex-1 flex-col">
        {inRepo ? (
          <>
            <main aria-label="Workspace" className="flex min-h-0 min-w-0 flex-1">
              {main}
            </main>
            <footer className="flex h-5 shrink-0 items-center justify-between border-t border-border bg-bg-deep px-2.5 text-[10px] text-text-subtle">
              <div className="flex items-center gap-2.5">
                <span className="text-text">{repo?.name}</span>
                <span className="text-branch-current">{status?.branch ?? "—"}</span>
                <span>
                  {remotes.length === 0 ? t("ws.noRemote") : remotes.map((r) => r.name).join(", ")}
                </span>
                {status?.upstream && (
                  <span className="font-mono">
                    ↑{status.ahead} ↓{status.behind}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2.5">
                {enableTerminal && (
                  <button
                    type="button"
                    className={`inline-flex items-center gap-1 hover:text-text-strong ${
                      terminalOpen ? "text-text-strong" : ""
                    }`}
                    onClick={() => setTerminalOpen(!terminalOpen)}
                  >
                    <IconTerminal className="h-3.5 w-3.5" />
                    {t("ws.terminal")}
                    <kbd className="rounded border border-border px-0.5 text-[8px]">Ctrl+`</kbd>
                  </button>
                )}
                <span>v{health?.appVersion ?? "0.1.0"}</span>
              </div>
            </footer>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 overflow-hidden">
            {showSidebar && <Sidebar />}
            <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <main
                aria-label="Área de trabalho"
                className="flex min-h-0 min-w-0 flex-1 overflow-hidden"
              >
                {main}
              </main>
            </div>
          </div>
        )}
      </div>
      <OperationOverlay />
      <BusyOverlay />
      <CheckoutBranchModal />
      <MergeInsightModal />
      <FileInspectorModal />
      <UpdateModal />
      <UpdateBanner />
      {feedbackOpen && <FeedbackModal onClose={() => setFeedbackOpen(false)} />}
      {openingRepoName !== null && <OpeningRepoOverlay name={openingRepoName} />}
      {error && (
        <AlertModal title="Algo deu errado" onClose={clearNotice}>
          {error}
        </AlertModal>
      )}
      {!error && notice && (
        <AlertModal title="Atenção" onClose={clearNotice}>
          {notice}
        </AlertModal>
      )}
      <DialogHost />
    </div>
  );
}

export default App;
