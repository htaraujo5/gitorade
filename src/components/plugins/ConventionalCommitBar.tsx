import { useState } from "react";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_CONVENTIONAL_COMMITS } from "../../plugins/builtin";
import {
  CONVENTIONAL_TYPES,
  formatConventionalCommit,
  validateConventionalCommit,
} from "../../plugins/helpers";

export function ConventionalCommitBar({
  commitMessage,
  onChangeMessage,
  disabled,
}: {
  commitMessage: string;
  onChangeMessage: (next: string) => void;
  disabled?: boolean;
}) {
  const plugin = usePluginStore((s) =>
    s.plugins.find((p) => p.id === PLUGIN_CONVENTIONAL_COMMITS),
  );
  const defaultType =
    typeof plugin?.config.defaultType === "string" ? plugin.config.defaultType : "feat";
  const enforceValidation = Boolean(plugin?.config.enforceValidation ?? true);

  const [type, setType] = useState<string>(defaultType);
  const [scope, setScope] = useState("");
  const [breaking, setBreaking] = useState(false);

  if (!plugin?.enabled) return null;

  const validation = validateConventionalCommit(commitMessage);

  const applyPrefix = () => {
    // Strip existing conventional prefix if present
    const stripped = commitMessage.replace(
      /^(feat|fix|refactor|docs|chore|test|style|perf|ci|build|revert)(\([^)]*\))?!?: ?/,
      "",
    );
    const next = formatConventionalCommit({
      type,
      scope,
      breaking,
      summary: stripped,
    });
    onChangeMessage(next);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <select
          aria-label="Tipo Conventional Commit"
          disabled={disabled}
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded border border-border bg-bg-deep px-1.5 py-0.5 text-[10px] text-text outline-none focus:border-primary"
        >
          {CONVENTIONAL_TYPES.map((ct) => (
            <option key={ct} value={ct}>
              {ct}
            </option>
          ))}
        </select>
        <input
          type="text"
          disabled={disabled}
          value={scope}
          onChange={(e) => setScope(e.target.value)}
          placeholder="escopo"
          className="min-w-0 flex-1 rounded border border-border bg-bg-deep px-1.5 py-0.5 text-[10px] text-text placeholder:text-text-subtle outline-none focus:border-primary"
        />
        <label
          title="Breaking change (!)"
          className="flex shrink-0 cursor-pointer items-center gap-0.5 rounded border border-border bg-bg-deep px-1 py-0.5 text-[10px] text-text-muted"
        >
          <input
            type="checkbox"
            disabled={disabled}
            checked={breaking}
            onChange={(e) => setBreaking(e.target.checked)}
            className="h-2.5 w-2.5 accent-danger"
          />
          !
        </label>
        <button
          type="button"
          disabled={disabled}
          onClick={applyPrefix}
          className="shrink-0 rounded border border-primary/40 bg-primary-soft/50 px-1.5 py-0.5 text-[10px] font-medium text-primary-text hover:bg-primary-soft disabled:opacity-40"
        >
          Aplicar
        </button>
      </div>
      {enforceValidation && commitMessage.trim().length > 0 && !validation.valid && (
        <div className="text-[9px] text-warning">
          Dica: use o formato <code>tipo(escopo): descrição</code> (ex: <code>feat: ...</code>).
        </div>
      )}
    </div>
  );
}
