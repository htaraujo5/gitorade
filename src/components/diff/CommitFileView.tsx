import { useMemo, useState, type ReactNode } from "react";
import { useAppStore } from "../../stores/appStore";
import { usePrefsStore } from "../../stores/prefsStore";
import { parseUnifiedDiff, toSplitRows, type DiffRowKind } from "../../lib/diffParse";
import { IconClose, IconSearch } from "../Icons";
import { CodeEditorView, CodeLine } from "./CodeEditorView";

/**
 * GitKraken-like commit file viewer:
 * path breadcrumb · Edit in WD · File/Diff toggle · prev/next · unified/split diff
 */
export function CommitFileView() {
  const {
    graph,
    filteredCommits,
    selectedCommitHash,
    selectedCommitFile,
    commitFiles,
    commitFileContent,
    commitFileViewMode,
    setCommitFileViewMode,
    diffText,
    selectCommitFile,
    navigateCommitFile,
    openCommitFileInWorkingDir,
    openFileInspector,
    busy,
  } = useAppStore();

  const [layout, setLayout] = useState<"unified" | "split">(usePrefsStore.getState().diffLayout);
  const commits = filteredCommits ?? graph?.commits ?? [];
  const selected = commits.find((c) => c.hash === selectedCommitHash);
  const fileIdx = commitFiles.findIndex((f) => f.path === selectedCommitFile);
  const currentFileStatus = (commitFiles[fileIdx]?.status ?? "").toLowerCase();
  const pathParts = (selectedCommitFile ?? "").split(/[/\\]/).filter(Boolean);

  const rows = useMemo(() => parseUnifiedDiff(diffText), [diffText]);
  const split = useMemo(() => toSplitRows(rows), [rows]);

  if (!selectedCommitFile || !selected) return null;

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg">
      <div className="flex items-center gap-2 border-b border-border bg-bg-secondary px-3 py-1.5">
        <div className="min-w-0 flex-1 truncate font-mono text-[11px] text-text">
          {pathParts.map((part, i) => (
            <span key={`${part}-${i}`}>
              {i > 0 && <span className="text-text-subtle"> / </span>}
              <span className={i === pathParts.length - 1 ? "text-text-strong" : "text-text-muted"}>
                {part}
              </span>
            </span>
          ))}
        </div>
        <span className="shrink-0 text-[10px] text-text-subtle">UTF-8</span>
        <button
          type="button"
          title="Fechar arquivo"
          className="rounded p-1 text-text-subtle hover:bg-surface hover:text-text-strong"
          onClick={() => void selectCommitFile(null)}
        >
          <IconClose className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
        <button
          type="button"
          disabled={busy}
          className="rounded border border-primary/40 bg-primary-soft/40 px-2.5 py-1 text-[11px] text-primary-text hover:bg-primary-soft disabled:opacity-40"
          onClick={() => void openCommitFileInWorkingDir()}
        >
          Edit in Working Directory
        </button>

        <div
          className="inline-flex rounded border border-border p-0.5"
          role="group"
          aria-label="Modo de visualização"
        >
          <ToggleBtn
            active={commitFileViewMode === "file"}
            onClick={() => setCommitFileViewMode("file")}
          >
            File View
          </ToggleBtn>
          <ToggleBtn
            active={commitFileViewMode === "diff"}
            onClick={() => setCommitFileViewMode("diff")}
          >
            Diff View
          </ToggleBtn>
        </div>

        <div className="ml-auto flex items-center gap-1">
          <GhostBtn
            title="Blame do arquivo neste commit"
            disabled={currentFileStatus.startsWith("d")}
            onClick={() =>
              openFileInspector(selectedCommitFile, { rev: selected.hash, mode: "blame" })
            }
          >
            Blame
          </GhostBtn>
          <GhostBtn
            title="Histórico do arquivo"
            onClick={() => openFileInspector(selectedCommitFile, { mode: "history" })}
          >
            History
          </GhostBtn>
          <GhostBtn
            title="Arquivo anterior"
            disabled={fileIdx <= 0}
            onClick={() => void navigateCommitFile(-1)}
          >
            ↑
          </GhostBtn>
          <GhostBtn
            title="Próximo arquivo"
            disabled={fileIdx < 0 || fileIdx >= commitFiles.length - 1}
            onClick={() => void navigateCommitFile(1)}
          >
            ↓
          </GhostBtn>
          <span className="px-1 font-mono text-[10px] text-text-subtle">
            {fileIdx >= 0 ? fileIdx + 1 : 0}/{commitFiles.length}
          </span>
          {commitFileViewMode === "diff" && (
            <div className="ml-1 inline-flex rounded border border-border p-0.5">
              <ToggleBtn active={layout === "unified"} onClick={() => setLayout("unified")}>
                Inline
              </ToggleBtn>
              <ToggleBtn active={layout === "split"} onClick={() => setLayout("split")}>
                Split
              </ToggleBtn>
            </div>
          )}
          <span className="rounded p-1 text-text-subtle" title="Busca no arquivo (em breve)">
            <IconSearch className="h-3.5 w-3.5" />
          </span>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {busy ? (
          <div className="p-6 text-[12px] text-text-subtle">Carregando…</div>
        ) : commitFileViewMode === "file" ? (
          <CodeEditorView
            text={commitFileContent}
            label={`Conteúdo de ${selectedCommitFile}`}
            emptyMessage="Conteúdo indisponível neste commit (arquivo removido ou binário)."
          />
        ) : diffText.trim() === "" ? (
          <div className="p-6 text-[12px] text-text-subtle">
            Sem diff textual (binário, rename sem delta, ou sem mudanças visíveis).
          </div>
        ) : layout === "unified" ? (
          <div className="min-h-0 flex-1 overflow-auto bg-code-bg">
            <UnifiedView rows={rows} />
          </div>
        ) : (
          <div className="min-h-0 flex-1 overflow-auto bg-code-bg">
            <SplitView rows={split} />
          </div>
        )}
      </div>
    </div>
  );
}

function ToggleBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded px-2 py-0.5 text-[10px] transition ${
        active ? "bg-surface-hover text-text-strong" : "text-text-subtle hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}

function GhostBtn({
  children,
  title,
  disabled,
  onClick,
}: {
  children: ReactNode;
  title?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      disabled={disabled}
      onClick={onClick}
      className="rounded px-1.5 py-0.5 text-[10px] text-text-muted hover:bg-surface hover:text-text-strong disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}

function UnifiedView({ rows }: { rows: ReturnType<typeof parseUnifiedDiff> }) {
  return (
    <pre className="p-0 font-mono text-[12px] leading-5" aria-label="Diff unificado">
      {rows.map((row, i) => (
        <div key={i} className={`flex ${rowClass(row.kind)}`}>
          <span className="w-10 shrink-0 select-none px-1 text-right text-border-strong">
            {row.oldLine ?? ""}
          </span>
          <span className="w-10 shrink-0 select-none px-1 text-right text-border-strong">
            {row.newLine ?? ""}
          </span>
          <span className="w-4 shrink-0 select-none text-center text-text-muted">
            {row.kind === "add" ? "+" : row.kind === "del" ? "−" : " "}
          </span>
          {row.kind === "hunk" || row.kind === "meta" ? (
            <span className="min-w-0 flex-1 whitespace-pre-wrap break-all">{row.text || " "}</span>
          ) : (
            <CodeLine text={row.text} lineKey={`u-${i}`} />
          )}
        </div>
      ))}
    </pre>
  );
}

function SplitView({ rows }: { rows: ReturnType<typeof toSplitRows> }) {
  return (
    <div className="grid grid-cols-2 font-mono text-[12px] leading-5" aria-label="Diff lado a lado">
      <div className="border-r border-border">
        <div className="sticky top-0 z-10 border-b border-border bg-bg-secondary px-3 py-1 text-[10px] uppercase tracking-wide text-text-muted">
          Antes
        </div>
        {rows.map((row, i) => (
          <SplitCell key={`l-${i}`} cell={row.left} lineKey={`sl-${i}`} />
        ))}
      </div>
      <div>
        <div className="sticky top-0 z-10 border-b border-border bg-bg-secondary px-3 py-1 text-[10px] uppercase tracking-wide text-text-muted">
          Depois
        </div>
        {rows.map((row, i) => (
          <SplitCell key={`r-${i}`} cell={row.right} lineKey={`sr-${i}`} />
        ))}
      </div>
    </div>
  );
}

function SplitCell({
  cell,
  lineKey,
}: {
  cell: { text: string; kind: DiffRowKind; line?: number } | null;
  lineKey: string;
}) {
  if (!cell) {
    return <div className="min-h-[20px] bg-bg-deep/50 px-2">&nbsp;</div>;
  }
  return (
    <div className={`flex min-h-[20px] ${rowClass(cell.kind)}`}>
      <span className="w-10 shrink-0 select-none px-1 text-right text-border-strong">
        {cell.line ?? ""}
      </span>
      {cell.kind === "hunk" || cell.kind === "meta" ? (
        <span className="min-w-0 flex-1 whitespace-pre-wrap break-all px-1">
          {cell.text || " "}
        </span>
      ) : (
        <span className="px-1">
          <CodeLine text={cell.text} lineKey={lineKey} />
        </span>
      )}
    </div>
  );
}

function rowClass(kind: DiffRowKind): string {
  switch (kind) {
    case "add":
      return "bg-success/15";
    case "del":
      return "bg-danger/15";
    case "hunk":
      return "bg-primary-soft/40 text-primary-text";
    case "meta":
      return "text-text-subtle";
    default:
      return "";
  }
}
