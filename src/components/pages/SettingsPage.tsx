import { useEffect, useState, type ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import { usePrefsStore, type AppPrefs } from "../../stores/prefsStore";
import { useUpdateStore } from "../../stores/updateStore";
import { useT, type MessageKey } from "../../i18n";
import logo from "../../assets/brand/logo.png";
import { ThemePicker } from "../themes/ThemePicker";
import { PluginsManager } from "../plugins/PluginsManager";
import {
  IconAbout,
  IconCredentials,
  IconKey,
  IconPalette,
  IconPlugins,
  IconSettings,
  IconTerminal,
} from "../Icons";

type SectionId =
  "general" | "appearance" | "git" | "terminal" | "identity" | "ssh" | "plugins" | "about";

const sectionDefs: { id: SectionId; labelKey: MessageKey; icon: ReactNode }[] = [
  {
    id: "general",
    labelKey: "settings.section.general",
    icon: <IconSettings className="h-3.5 w-3.5" />,
  },
  {
    id: "appearance",
    labelKey: "settings.section.appearance",
    icon: <IconPalette className="h-3.5 w-3.5" />,
  },
  { id: "git", labelKey: "settings.section.git", icon: <IconSettings className="h-3.5 w-3.5" /> },
  {
    id: "terminal",
    labelKey: "settings.section.terminal",
    icon: <IconTerminal className="h-3.5 w-3.5" />,
  },
  {
    id: "identity",
    labelKey: "settings.section.identity",
    icon: <IconCredentials className="h-3.5 w-3.5" />,
  },
  { id: "ssh", labelKey: "settings.section.ssh", icon: <IconKey className="h-3.5 w-3.5" /> },
  {
    id: "plugins",
    labelKey: "settings.section.plugins",
    icon: <IconPlugins className="h-3.5 w-3.5" />,
  },
  { id: "about", labelKey: "settings.section.about", icon: <IconAbout className="h-3.5 w-3.5" /> },
];

/** Preferences tab: left categories + working options (GitKraken-like). */
export function SettingsPage({ initialSection = "general" }: { initialSection?: SectionId }) {
  const t = useT();
  const [section, setSection] = useState<SectionId>(initialSection);
  const [showSaved, setShowSaved] = useState(false);
  const prefs = usePrefsStore();
  const prefsSavedAt = usePrefsStore((s) => s.prefsSavedAt);
  const clearPrefsSaved = usePrefsStore((s) => s.clearPrefsSaved);
  const { health, profiles, openCredentialsTab } = useAppStore();

  useEffect(() => {
    if (!prefsSavedAt) return;
    setShowSaved(true);
    const hide = window.setTimeout(() => {
      setShowSaved(false);
      clearPrefsSaved();
    }, 1600);
    return () => window.clearTimeout(hide);
  }, [prefsSavedAt, clearPrefsSaved]);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-bg">
      <aside className="flex w-44 shrink-0 flex-col border-r border-border bg-bg-secondary">
        <div className="border-b border-border px-2.5 py-2">
          <div className="text-[11px] font-medium text-text-strong">{t("settings.title")}</div>
          <div className="text-[9px] text-text-subtle">{t("settings.subtitle")}</div>
        </div>
        <nav className="flex-1 space-y-px overflow-auto p-1.5">
          {sectionDefs.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSection(s.id)}
              className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-[11px] leading-tight transition-all duration-150 ${
                section === s.id
                  ? "bg-primary-soft text-text-strong"
                  : "text-text-muted hover:translate-x-0.5 hover:bg-surface hover:text-text"
              }`}
            >
              <span className="shrink-0 opacity-80">{s.icon}</span>
              {t(s.labelKey)}
            </button>
          ))}
        </nav>
        <div className="border-t border-border p-1.5">
          <button
            type="button"
            className="w-full rounded px-2 py-1 text-[10px] text-text-muted hover:bg-surface hover:text-text"
            onClick={() => prefs.resetPrefs()}
          >
            {t("settings.reset")}
          </button>
        </div>
      </aside>

      <div className="relative min-h-0 min-w-0 flex-1 overflow-auto p-5">
        <div
          className={`pointer-events-none absolute right-5 top-4 z-10 transition-opacity duration-300 ${
            showSaved ? "opacity-100" : "opacity-0"
          }`}
          aria-live="polite"
        >
          <span className="inline-flex items-center gap-1.5 rounded-md border border-success/50 bg-success/15 px-2.5 py-1 text-[11px] font-medium text-branch-current shadow-lg shadow-black/30">
            <span aria-hidden>✓</span>
            {t("common.saved")}
          </span>
        </div>
        <div key={section} className="gk-fade-slide mx-auto max-w-xl space-y-3.5">
          {section === "general" && (
            <>
              <Header title={t("settings.general.title")} desc={t("settings.general.desc")} />
              <SelectRow
                label={t("settings.language")}
                value={prefs.language}
                options={[
                  { value: "pt-BR", label: t("settings.lang.pt") },
                  { value: "en", label: t("settings.lang.en") },
                ]}
                onChange={(v) => prefs.setPref("language", v as AppPrefs["language"])}
              />
              <ToggleRow
                label={t("settings.confirmDangerous")}
                hint={t("settings.confirmDangerous.hint")}
                checked={prefs.confirmDangerous}
                onChange={(v) => prefs.setPref("confirmDangerous", v)}
              />
              <ToggleRow
                label={t("settings.openLastRepo")}
                hint={t("settings.openLastRepo.hint")}
                checked={prefs.openLastRepoOnStart}
                onChange={(v) => prefs.setPref("openLastRepoOnStart", v)}
              />
              <div className="rounded border border-border bg-bg-secondary px-2.5 py-2">
                <div className="mb-1 text-[11px] text-text-strong">
                  {t("settings.projectsPath")}
                </div>
                <div className="mb-1.5 text-[10px] leading-snug text-text-subtle">
                  {t("settings.projectsPath.hint")}
                </div>
                <input
                  className="w-full rounded border border-border bg-bg-deep px-2 py-1 font-mono text-[11px] text-text outline-none focus:border-primary"
                  value={prefs.projectsPath}
                  onChange={(e) => prefs.setPref("projectsPath", e.target.value)}
                  placeholder="C:\Users\...\Projects"
                />
              </div>
            </>
          )}

          {section === "appearance" && (
            <>
              <Header title={t("settings.appearance.title")} desc={t("settings.appearance.desc")} />
              <ThemePicker />
              <ToggleRow
                label={t("settings.avatars")}
                hint={t("settings.avatars.hint")}
                checked={prefs.showAvatars}
                onChange={(v) => prefs.setPref("showAvatars", v)}
              />
              <ToggleRow
                label={t("settings.relativeDates")}
                hint={t("settings.relativeDates.hint")}
                checked={prefs.relativeDates}
                onChange={(v) => prefs.setPref("relativeDates", v)}
              />
              <SelectRow
                label={t("settings.diffLayout")}
                value={prefs.diffLayout}
                options={[
                  { value: "unified", label: t("settings.diff.unified") },
                  { value: "split", label: t("settings.diff.split") },
                ]}
                onChange={(v) => prefs.setPref("diffLayout", v as AppPrefs["diffLayout"])}
              />
            </>
          )}

          {section === "git" && (
            <>
              <Header title={t("settings.git.title")} desc={t("settings.git.desc")} />
              <NumberRow
                label={t("settings.graphLimit")}
                hint={t("settings.graphLimit.hint")}
                value={prefs.graphCommitLimit}
                min={50}
                max={500}
                step={25}
                onChange={(v) => prefs.setPref("graphCommitLimit", v)}
              />
              <NumberRow
                label={t("settings.statusPoll")}
                hint={t("settings.statusPoll.hint")}
                value={prefs.statusPollSeconds}
                min={2}
                max={30}
                step={1}
                onChange={(v) => prefs.setPref("statusPollSeconds", v)}
              />
              <InfoCard title={t("settings.gitSystem")}>
                <p>
                  {health?.git.available
                    ? t("settings.gitAvailable", {
                        version: health.git.version ?? t("settings.gitUnknownVersion"),
                      })
                    : (health?.git.message ?? t("settings.gitMissing"))}
                </p>
                {health?.git.path && (
                  <p className="mt-1 font-mono text-[11px] text-text-subtle">{health.git.path}</p>
                )}
              </InfoCard>
            </>
          )}

          {section === "terminal" && (
            <>
              <Header title={t("settings.terminal.title")} desc={t("settings.terminal.desc")} />
              <ToggleRow
                label={t("settings.enableTerminal")}
                checked={prefs.enableTerminal}
                onChange={(v) => {
                  prefs.setPref("enableTerminal", v);
                  void import("../../lib/api").then((api) => api.terminalSetEnabled(v));
                  if (!v) useAppStore.getState().setTerminalOpen(false);
                }}
              />
              <NumberRow
                label={t("settings.terminalFont")}
                value={prefs.terminalFontSize}
                min={10}
                max={18}
                step={1}
                onChange={(v) => prefs.setPref("terminalFontSize", v)}
              />
              <ToggleRow
                label={t("settings.terminalOpenDefault")}
                checked={prefs.terminalOpenByDefault}
                onChange={(v) => prefs.setPref("terminalOpenByDefault", v)}
              />
            </>
          )}

          {section === "identity" && (
            <>
              <Header title={t("settings.identity.title")} desc={t("settings.identity.desc")} />
              <InfoCard title={t("settings.identity.profiles")}>
                {profiles.length === 0 ? (
                  <p>{t("settings.identity.empty")}</p>
                ) : (
                  <ul className="space-y-1.5">
                    {profiles.map((p) => (
                      <li key={p.id} className="flex justify-between gap-2 text-[12px]">
                        <span className="truncate text-text-strong">{p.name}</span>
                        <span className="truncate text-text-subtle">{p.email}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </InfoCard>
              <button
                type="button"
                className="rounded border border-primary/40 bg-primary-soft/30 px-3 py-2 text-[12px] text-primary-text hover:bg-primary-soft"
                onClick={() => openCredentialsTab()}
              >
                {t("settings.identity.open")}
              </button>
            </>
          )}

          {section === "ssh" && <SshSection />}
          {section === "plugins" && <PluginsSection />}
          {section === "about" && <AboutSection />}
        </div>
      </div>
    </div>
  );
}

export function SshKeysPage() {
  const t = useT();
  return (
    <div className="flex min-h-0 flex-1 overflow-auto bg-bg p-6">
      <div className="mx-auto w-full max-w-xl space-y-5">
        <Header title={t("settings.ssh.title")} desc={t("settings.ssh.desc")} />
        <SshSection />
      </div>
    </div>
  );
}

export function PluginsPage() {
  const t = useT();
  return (
    <div className="flex min-h-0 flex-1 overflow-auto bg-bg p-6">
      <div className="mx-auto w-full max-w-xl space-y-5">
        <Header title={t("settings.plugins.title")} desc={t("settings.plugins.desc")} />
        <PluginsSection />
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="flex min-h-0 flex-1 overflow-auto bg-bg p-6">
      <div className="mx-auto w-full max-w-xl space-y-5">
        <AboutSection />
      </div>
    </div>
  );
}

function SshSection() {
  const { profiles, refreshProfiles, busy, setAppView } = useAppStore();
  const [notice, setNotice] = useState<string | null>(null);
  const [discovered, setDiscovered] = useState<string[]>([]);
  const [sshDir, setSshDir] = useState<string | null>(null);
  const [manualProfileId, setManualProfileId] = useState<string | null>(null);
  const [manualPathInput, setManualPathInput] = useState<string>("");

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const { listSshKeys, sshKeysDir } = await import("../../lib/api");
        const [keys, dir] = await Promise.all([listSshKeys(), sshKeysDir()]);
        if (!cancelled) {
          setDiscovered(keys);
          setSshDir(dir);
        }
      } catch {
        if (!cancelled) {
          setDiscovered([]);
          setSshDir(null);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const assignKey = async (profileId: string, keyPath: string | null) => {
    const profile = profiles.find((p) => p.id === profileId);
    if (!profile) return;
    const { updateProfile } = await import("../../lib/api");
    const normalized = keyPath && keyPath.trim().length > 0 ? keyPath.trim() : null;
    await updateProfile({
      id: profile.id,
      name: profile.name,
      email: profile.email,
      provider: profile.provider,
      sshKeyPath: normalized,
      avatarData: profile.avatarData ?? null,
    });
    await refreshProfiles();
    setManualProfileId(null);
    setManualPathInput("");
    setNotice(
      normalized
        ? `Chave associada a ${profile.name}`
        : `Chave desvinculada de ${profile.name}`,
    );
  };

  const pickKey = async (profileId: string) => {
    try {
      const { open } = await import("@tauri-apps/plugin-dialog");
      // Open inside ~/.ssh so Linux users don't need to navigate into a hidden folder.
      const selected = await open({
        multiple: false,
        title: "Selecionar chave privada SSH",
        defaultPath: sshDir ?? discovered[0] ?? undefined,
      });
      if (!selected || Array.isArray(selected)) return;
      await assignKey(profileId, selected);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
    }
  };

  const handleManualSubmit = (profileId: string) => {
    void assignKey(profileId, manualPathInput).catch((err) => {
      setNotice(err instanceof Error ? err.message : String(err));
    });
  };

  return (
    <>
      <InfoCard title="Agente SSH">
        <p>
          O Gitorade usa o ssh-agent do sistema (e AskPass embutido) para autenticação em remotes.
          Associe uma chave privada a um perfil para referência (path).
        </p>
        <p className="mt-2 text-[11px] text-text-subtle">
          Dica Linux: No seletor de arquivos, pastas que começam com ponto (
          <code className="text-text-muted">.ssh</code>) são ocultadas por padrão. Pressione{" "}
          <kbd className="rounded border border-border-strong bg-bg-deep px-1 py-0.5 text-[10px] text-text">
            Ctrl+H
          </kbd>{" "}
          na janela do seletor para exibir pastas ocultas, ou use o botão{" "}
          <strong>Digitar caminho</strong> abaixo.
        </p>
      </InfoCard>

      {notice && (
        <div className="rounded border border-border bg-bg-secondary px-3 py-2 text-[11px] text-primary-text">
          {notice}
        </div>
      )}

      {sshDir && (
        <div className="rounded border border-border bg-bg-deep px-3 py-2 text-[11px] text-text-muted">
          Pasta ~/.ssh identificada: <code className="font-mono text-text">{sshDir}</code>
        </div>
      )}

      <div className="space-y-2">
        <div className="text-[11px] font-medium uppercase tracking-wide text-text-subtle">
          Detectadas em ~/.ssh
        </div>
        {discovered.length === 0 ? (
          <p className="text-[12px] text-text-subtle">
            Nenhuma chave privada encontrada automaticamente. Se instalou via Snap, certifique-se de
            conectar a interface:{" "}
            <code className="text-text-muted">sudo snap connect gitorade:ssh-keys</code> e reabra o
            app. Você também pode digitar o caminho manualmente abaixo.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {discovered.map((path) => (
              <li
                key={path}
                className="rounded border border-border bg-bg-secondary px-3 py-2 font-mono text-[11px] text-text"
              >
                <div className="truncate">{path}</div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="space-y-2">
        <div className="text-[11px] font-medium uppercase tracking-wide text-text-subtle">
          Chaves por perfil
        </div>
        {profiles.length === 0 ? (
          <p className="text-[12px] text-text-subtle">
            Crie um perfil em Credenciais para vincular uma chave.
          </p>
        ) : (
          profiles.map((p) => {
            const isEditing = manualProfileId === p.id;
            return (
              <div
                key={p.id}
                className="space-y-2 rounded border border-border bg-bg-secondary p-3"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[12px] font-medium text-text-strong">
                      {p.name}
                    </div>
                    <div className="truncate font-mono text-[10px] text-text-muted">
                      {p.sshKeyPath ?? "Nenhuma chave associada"}
                    </div>
                  </div>

                  {!isEditing && (
                    <>
                      {discovered.length > 0 && (
                        <select
                          className="max-w-[180px] rounded border border-border bg-bg-deep px-1.5 py-1 text-[10px] text-text disabled:opacity-40"
                          disabled={busy}
                          defaultValue=""
                          aria-label={`Chave detectada para ${p.name}`}
                          onChange={(e) => {
                            const value = e.target.value;
                            e.target.value = "";
                            if (!value) return;
                            void assignKey(p.id, value).catch((err) => {
                              setNotice(err instanceof Error ? err.message : String(err));
                            });
                          }}
                        >
                          <option value="">Detectada…</option>
                          {discovered.map((path) => (
                            <option key={path} value={path}>
                              {path.split(/[/\\]/).pop() ?? path}
                            </option>
                          ))}
                        </select>
                      )}

                      <button
                        type="button"
                        disabled={busy}
                        className="shrink-0 rounded border border-border px-2 py-1 text-[10px] text-text hover:bg-surface disabled:opacity-40"
                        onClick={() => void pickKey(p.id)}
                        title="Abrir seletor de arquivos (pressione Ctrl+H se a pasta .ssh estiver oculta)"
                      >
                        Escolher…
                      </button>

                      <button
                        type="button"
                        disabled={busy}
                        className="shrink-0 rounded border border-border px-2 py-1 text-[10px] text-text hover:bg-surface disabled:opacity-40"
                        onClick={() => {
                          setManualProfileId(p.id);
                          setManualPathInput(p.sshKeyPath ?? "");
                        }}
                      >
                        Digitar caminho
                      </button>

                      {p.sshKeyPath && (
                        <button
                          type="button"
                          disabled={busy}
                          className="shrink-0 rounded border border-danger/30 px-2 py-1 text-[10px] text-danger hover:bg-danger/10 disabled:opacity-40"
                          onClick={() => void assignKey(p.id, null)}
                        >
                          Desvincular
                        </button>
                      )}
                    </>
                  )}
                </div>

                {isEditing && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 pt-2 border-t border-border/60">
                    <input
                      type="text"
                      className="min-w-0 flex-1 rounded border border-border bg-bg-deep px-2 py-1 font-mono text-[11px] text-text-strong placeholder-text-subtle focus:border-primary focus:outline-none"
                      placeholder="Ex: ~/.ssh/id_ed25519 ou /home/usuario/.ssh/id_rsa"
                      value={manualPathInput}
                      onChange={(e) => setManualPathInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleManualSubmit(p.id);
                        } else if (e.key === "Escape") {
                          setManualProfileId(null);
                        }
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded bg-success px-2.5 py-1 text-[10px] font-medium text-white hover:bg-success-hover disabled:opacity-40"
                      onClick={() => handleManualSubmit(p.id)}
                    >
                      Salvar
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      className="rounded border border-border px-2 py-1 text-[10px] text-text-muted hover:bg-surface hover:text-text"
                      onClick={() => setManualProfileId(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <button
        type="button"
        className="text-[12px] text-primary hover:underline"
        onClick={() => setAppView("credentials")}
      >
        Gerenciar perfis →
      </button>
    </>
  );
}

function PluginsSection() {
  return <PluginsManager />;
}

function UpdatesCard() {
  const t = useT();
  const autoCheck = usePrefsStore((s) => s.autoCheckUpdates);
  const skipped = usePrefsStore((s) => s.skippedUpdateVersion);
  const setPref = usePrefsStore((s) => s.setPref);
  const { info, phase, lastCheckedAt, checkNow } = useUpdateStore();
  const checking = phase === "checking";
  const snap = info?.managedBy === "snap";

  return (
    <>
      <InfoCard title={t("settings.updates.title")}>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            {info?.available ? (
              <p className="text-branch-current">
                {t("settings.updates.available", { version: info.latestVersion })}
              </p>
            ) : info ? (
              <p>{t("settings.updates.upToDate")}</p>
            ) : (
              <p className="text-text-muted">{t("settings.updates.desc")}</p>
            )}
            {snap && (
              <p className="mt-0.5 text-[11px] text-text-muted">{t("settings.updates.snap")}</p>
            )}
            {lastCheckedAt && (
              <p className="mt-0.5 text-[10px] text-text-subtle">
                {t("settings.updates.lastChecked", {
                  time: new Date(lastCheckedAt).toLocaleTimeString(),
                })}
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={checking}
            onClick={() => void checkNow()}
            className="shrink-0 rounded border border-accent bg-accent/15 px-3 py-1 text-[11px] font-medium text-text-strong hover:bg-accent/25 disabled:opacity-40"
          >
            {checking ? t("settings.updates.checking") : t("settings.updates.check")}
          </button>
        </div>
      </InfoCard>
      <ToggleRow
        label={t("settings.updates.auto")}
        hint={
          skipped
            ? t("settings.updates.autoHintSkipped", { version: skipped })
            : t("settings.updates.autoHint")
        }
        checked={autoCheck}
        onChange={(v) => {
          setPref("autoCheckUpdates", v);
          if (v && skipped) setPref("skippedUpdateVersion", "");
        }}
      />
    </>
  );
}

function AboutSection() {
  const t = useT();
  const health = useAppStore((s) => s.health);
  return (
    <>
      <div className="flex flex-col items-center gap-4 self-center text-center">
        <img src={logo} alt="" className="h-28 w-28 object-contain" aria-hidden />
        <div>
          <div className="text-[28px] font-semibold tracking-tight text-text-strong">gitorade</div>
          <p className="mt-1 text-[14px] text-text-muted">{t("dash.tagline")}</p>
        </div>
      </div>
      <InfoCard title={t("settings.about.title")}>
        <p>{t("settings.about.version", { version: health?.appVersion ?? "0.1.0" })}</p>
        <p className="mt-2 text-[12px] text-text-muted">{t("settings.about.desc")}</p>
      </InfoCard>
      <UpdatesCard />
    </>
  );
}

function Header({ title, desc }: { title: string; desc: string }) {
  return (
    <div>
      <h1 className="text-[14px] font-medium text-text-strong">{title}</h1>
      <p className="mt-0.5 text-[11px] leading-snug text-text-subtle">{desc}</p>
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded border border-border bg-bg-secondary px-2.5 py-2">
      <div className="mb-1 text-[9px] font-medium uppercase tracking-wide text-text-subtle">
        {title}
      </div>
      <div className="text-[11px] leading-snug text-text">{children}</div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-3 rounded border border-border bg-bg-secondary px-2.5 py-2">
      <div className="min-w-0">
        <div className="text-[11px] leading-snug text-text-strong">{label}</div>
        {hint && <div className="mt-0.5 text-[10px] leading-snug text-text-subtle">{hint}</div>}
      </div>
      <input
        type="checkbox"
        className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-primary"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function SelectRow({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  return (
    <div className="rounded border border-border bg-bg-secondary px-2.5 py-2">
      <div className="mb-1 text-[11px] text-text-strong">{label}</div>
      <select
        className="w-full rounded border border-border bg-bg-deep px-2 py-1 text-[11px] text-text outline-none focus:border-primary"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function NumberRow({
  label,
  hint,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="rounded border border-border bg-bg-secondary px-2.5 py-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="text-[11px] text-text-strong">{label}</div>
        <span className="font-mono text-[10px] text-text-muted">{value}</span>
      </div>
      {hint && <div className="mb-1.5 text-[10px] leading-snug text-text-subtle">{hint}</div>}
      <input
        type="range"
        className="w-full accent-primary"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}
