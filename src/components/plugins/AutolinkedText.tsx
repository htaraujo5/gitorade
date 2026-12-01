import { useMemo } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { useAppStore } from "../../stores/appStore";
import { usePluginStore } from "../../stores/pluginStore";
import { PLUGIN_ISSUE_AUTOLINKER } from "../../plugins/builtin";
import { extractAutolinks, githubRepoWebBase } from "../../plugins/helpers";
import type { LinkPatternRule } from "../../plugins/types";

export function AutolinkedText({ text }: { text: string }) {
  const plugins = usePluginStore((s) => s.plugins);
  const remotes = useAppStore((s) => s.remotes);

  const rules = useMemo<LinkPatternRule[]>(() => {
    const collected: LinkPatternRule[] = [];

    // Built-in Issue & PR Autolinker plugin
    const autolinker = plugins.find((p) => p.id === PLUGIN_ISSUE_AUTOLINKER);
    if (autolinker?.enabled) {
      const autoDetect = Boolean(autolinker.config.autoDetectGithubRemote ?? true);
      if (autoDetect) {
        const origin = remotes.find((r) => r.name === "origin") ?? remotes[0];
        const ghBase = githubRepoWebBase(origin?.fetchUrl ?? origin?.pushUrl);
        if (ghBase) {
          collected.push({
            id: "builtin-github-issue",
            label: "GitHub Issue/PR",
            pattern: "#(\\d+)",
            urlTemplate: `${ghBase}/issues/$1`,
          });
        }
      }

      const prefix =
        typeof autolinker.config.customPrefix === "string"
          ? autolinker.config.customPrefix.trim()
          : "";
      const tpl =
        typeof autolinker.config.customUrlTemplate === "string"
          ? autolinker.config.customUrlTemplate.trim()
          : "";
      if (prefix && tpl && /^[A-Za-z0-9_-]{1,20}$/.test(prefix)) {
        collected.push({
          id: "builtin-custom-tracker",
          label: prefix,
          pattern: `\\b(${prefix}-\\d+)\\b`,
          urlTemplate: tpl,
        });
      }
    }

    // External plugins contributing linkPatterns
    for (const p of plugins) {
      if (!p.enabled || !p.contributes.linkPatterns) continue;
      collected.push(...p.contributes.linkPatterns);
    }

    return collected;
  }, [plugins, remotes]);

  const segments = useMemo(() => extractAutolinks(text, rules), [text, rules]);

  return (
    <>
      {segments.map((seg, idx) =>
        seg.kind === "link" ? (
          <button
            key={idx}
            type="button"
            title={seg.url}
            onClick={() => void openUrl(seg.url)}
            className="inline font-medium text-primary hover:underline"
          >
            {seg.text}
          </button>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}
