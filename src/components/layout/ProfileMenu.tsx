import { useEffect, useRef, useState, type ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import { UserAvatar } from "../UserAvatar";
import { useT } from "../../i18n";

/** GitKraken-style profile menu: identity lives here, not in the commit form. */
export function ProfileMenu() {
  const t = useT();
  const profiles = useAppStore((s) => s.profiles);
  const workspaceProfileId = useAppStore((s) => s.workspaceProfileId);
  const commitOverrideProfileId = useAppStore((s) => s.commitOverrideProfileId);
  const setWorkspaceProfileId = useAppStore((s) => s.setWorkspaceProfileId);
  const setAppView = useAppStore((s) => s.setAppView);
  const repositories = useAppStore((s) => s.repositories);
  const activeRepoId = useAppStore((s) => s.activeRepoId);

  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const repo = repositories.find((r) => r.id === activeRepoId);
  const workspace = profiles.find((p) => p.id === workspaceProfileId) ?? profiles[0] ?? null;
  const signature =
    profiles.find((p) => p.id === commitOverrideProfileId) ?? repo?.activeProfile ?? workspace;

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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 rounded px-1.5 py-1 text-left hover:bg-surface-hover ${
          open ? "bg-surface-hover" : ""
        }`}
      >
        <Avatar
          name={workspace?.name ?? "?"}
          email={workspace?.email}
          src={workspace?.avatarData}
          size={22}
        />
        <span className="max-w-[110px] truncate text-[11px] font-normal text-text">
          {workspace?.name ?? "Workspace"}
        </span>
        <ChevronDown />
      </button>

      {open && (
        <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-[280px] overflow-hidden rounded-md border border-border-strong bg-surface shadow-2xl shadow-black/50">
          <Section title={t("profile.workspace")}>
            {profiles.length === 0 ? (
              <p className="px-3 py-2 text-[11px] text-text-muted">
                Nenhum perfil. Crie um em Credenciais.
              </p>
            ) : (
              profiles.map((p) => {
                const selected = p.id === workspace?.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-surface-hover ${
                      selected ? "bg-primary-soft" : ""
                    }`}
                    onClick={() => {
                      setWorkspaceProfileId(p.id);
                      setOpen(false);
                    }}
                  >
                    <Avatar name={p.name} email={p.email} src={p.avatarData} size={26} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-text-strong">
                        {p.name}
                      </div>
                      <div className="truncate text-[10px] text-text-muted">{p.email}</div>
                    </div>
                    {selected && <span className="text-[10px] text-branch-current">✓</span>}
                  </button>
                );
              })
            )}
          </Section>

          <Section title="Commit signature">
            <div className="px-3 py-2">
              <div className="text-[12px] text-text-strong">{signature?.name ?? "—"}</div>
              <div className="truncate text-[11px] text-text-muted">
                {signature?.email ?? "sem email"}
              </div>
            </div>
          </Section>

          <Section title="Account">
            <MenuItem
              label={t("profile.manageWorkspaces")}
              onClick={() => {
                setOpen(false);
                setAppView("credentials");
              }}
            />
            <MenuItem
              label="Preferências"
              onClick={() => {
                setOpen(false);
                setAppView("settings");
              }}
            />
            <MenuItem
              label="Sobre o Gitorade"
              onClick={() => {
                setOpen(false);
                setAppView("about");
              }}
            />
          </Section>
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-border-strong last:border-b-0">
      <div className="px-3 pb-1 pt-2.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
        {title}
      </div>
      {children}
    </div>
  );
}

function MenuItem({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center px-3 py-2 text-left text-[12px] text-text-strong hover:bg-surface-hover"
    >
      {label}
    </button>
  );
}

function Avatar({
  name,
  email,
  src,
  size,
}: {
  name: string;
  email?: string | null;
  src?: string | null;
  size: number;
}) {
  return (
    <UserAvatar name={name} email={email} src={src} size={size} rounded="sm" gradientFallback />
  );
}

function ChevronDown() {
  return (
    <svg width="10" height="10" viewBox="0 0 16 16" className="text-text-muted" aria-hidden>
      <path fill="currentColor" d="M4 6l4 4 4-4H4z" />
    </svg>
  );
}
