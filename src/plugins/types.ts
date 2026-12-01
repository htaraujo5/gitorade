import type { ThemeDefinition } from "../themes/schema";

export type PluginSettingField =
  | {
      key: string;
      type: "boolean";
      label: string;
      hint?: string;
      defaultValue: boolean;
    }
  | {
      key: string;
      type: "string" | "password";
      label: string;
      hint?: string;
      placeholder?: string;
      defaultValue: string;
    }
  | {
      key: string;
      type: "select";
      label: string;
      hint?: string;
      options: { value: string; label: string }[];
      defaultValue: string;
    };

export type LinkPatternRule = {
  id: string;
  label: string;
  /** Regex pattern with at least 1 capture group, e.g. `#(\\d+)` */
  pattern: string;
  /** HTTPS URL template using `$1` placeholder, e.g. `https://github.com/owner/repo/issues/$1` */
  urlTemplate: string;
};

export type PluginContributes = {
  themes?: ThemeDefinition[];
  linkPatterns?: LinkPatternRule[];
  stagingHelper?: boolean;
  workspacePanel?: "git-hooks" | "insights";
};

export type RegisteredPlugin = {
  id: string;
  name: string;
  version: string;
  description: string;
  author: string;
  builtin: boolean;
  installPath?: string;
  permissions: string[];
  defaultEnabled?: boolean;
  settingsSchema?: PluginSettingField[];
  contributes: PluginContributes;
  enabled: boolean;
  config: Record<string, unknown>;
};
