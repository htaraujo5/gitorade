import type { RegisteredPlugin } from "./types";

export const PLUGIN_CONVENTIONAL_COMMITS = "conventional-commits";
export const PLUGIN_ISSUE_AUTOLINKER = "issue-autolinker";
export const PLUGIN_GIT_HOOKS = "git-hooks-manager";

export const BUILTIN_PLUGINS: Omit<RegisteredPlugin, "enabled" | "config">[] = [
  {
    id: PLUGIN_CONVENTIONAL_COMMITS,
    name: "Conventional Commits",
    version: "1.0.0",
    description:
      "Assistente no painel de commit para montar e validar mensagens no padrão Conventional Commits (feat, fix, refactor, docs, chore...).",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["ui:staging-widget", "commit:validate"],
    settingsSchema: [
      {
        key: "enforceValidation",
        type: "boolean",
        label: "Alertar quando a mensagem não seguir o padrão",
        hint:
          "Exibe um aviso visual no painel de staging se o título não começar com tipo válido.",
        defaultValue: true,
      },
      {
        key: "defaultType",
        type: "select",
        label: "Tipo padrão sugerido",
        options: [
          { value: "feat", label: "feat — Nova funcionalidade" },
          { value: "fix", label: "fix — Correção de bug" },
          { value: "refactor", label: "refactor — Refatoração" },
          { value: "docs", label: "docs — Documentação" },
          { value: "chore", label: "chore — Manutenção" },
          { value: "test", label: "test — Testes" },
          { value: "style", label: "style — Estilo / formatação" },
          { value: "perf", label: "perf — Performance" },
        ],
        defaultValue: "feat",
      },
    ],
    contributes: {
      stagingHelper: true,
    },
  },
  {
    id: PLUGIN_ISSUE_AUTOLINKER,
    name: "Issue & PR Autolinker",
    version: "1.0.0",
    description:
      "Transforma referências como #123 ou chaves de ticket (ex: PROJ-42) em links clicáveis nos detalhes do commit.",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["ui:commit-details", "opener:https"],
    settingsSchema: [
      {
        key: "autoDetectGithubRemote",
        type: "boolean",
        label: "Detectar repositório GitHub automaticamente pelo remote origin",
        hint: "Links #123 abrirão automaticamente as issues/PRs do repositório GitHub conectado.",
        defaultValue: true,
      },
      {
        key: "customPrefix",
        type: "string",
        label: "Prefixo de ticket customizado (ex: PROJ)",
        hint: "Detecta padrões como PROJ-123 nas mensagens de commit.",
        placeholder: "PROJ",
        defaultValue: "",
      },
      {
        key: "customUrlTemplate",
        type: "string",
        label: "URL do tracker customizado (use $1 para o ticket completo)",
        hint: "Apenas URLs HTTPS são permitidas por segurança.",
        placeholder: "https://suaempresa.atlassian.net/browse/$1",
        defaultValue: "",
      },
    ],
    contributes: {},
  },
  {
    id: PLUGIN_GIT_HOOKS,
    name: "Git Hooks Manager",
    version: "1.0.0",
    description:
      "Interface visual no workspace para visualizar, criar, editar e ativar/desativar hooks em .git/hooks/.",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: false,
    permissions: ["repo:hooks-read", "repo:hooks-write", "ui:workspace-panel"],
    settingsSchema: [],
    contributes: {
      workspacePanel: "git-hooks",
    },
  },
];
