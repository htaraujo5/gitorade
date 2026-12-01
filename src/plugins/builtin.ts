import type { RegisteredPlugin } from "./types";

export const PLUGIN_CONVENTIONAL_COMMITS = "conventional-commits";
export const PLUGIN_ISSUE_AUTOLINKER = "issue-autolinker";
export const PLUGIN_GIT_HOOKS = "git-hooks-manager";
export const PLUGIN_AI_ASSISTANT = "ai-assistant";
export const PLUGIN_DIFF_GUARD = "diff-guard";
export const PLUGIN_DIFF_TOOLS = "diff-tools";
export const PLUGIN_REMOTE_HUB = "remote-hub";
export const PLUGIN_REPO_INSIGHTS = "repo-insights";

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
        hint: "Exibe um aviso visual no painel de staging se o título não começar com tipo válido.",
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
  {
    id: PLUGIN_AI_ASSISTANT,
    name: "AI Assistant (BYOK & Local)",
    version: "1.0.0",
    description:
      "Use sua própria chave de IA (OpenAI, Gemini, Anthropic) ou um modelo local (Ollama, LM Studio) para gerar mensagens de commit e analisar diffs/commits.",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["repo:diff-read", "network:ai-provider", "ui:staging-widget", "ui:diff-bar"],
    settingsSchema: [
      {
        key: "provider",
        type: "select",
        label: "Provedor de IA",
        hint: "Escolha uma API na nuvem (BYOK) ou Ollama / servidor local compatível com OpenAI.",
        options: [
          { value: "ollama", label: "Ollama (Local — sem API key)" },
          { value: "openai", label: "OpenAI (GPT-4o / o3-mini)" },
          { value: "gemini", label: "Google Gemini" },
          { value: "anthropic", label: "Anthropic Claude" },
          { value: "custom", label: "Custom / OpenAI-compatible (LM Studio, OpenRouter, Groq)" },
        ],
        defaultValue: "ollama",
      },
      {
        key: "model",
        type: "string",
        label: "Modelo",
        hint:
          "Ex.: llama3.2, qwen2.5-coder, gpt-4o-mini, gemini-2.5-flash, claude-3-5-haiku-latest",
        placeholder: "llama3.2",
        defaultValue: "llama3.2",
      },
      {
        key: "apiKey",
        type: "password",
        label: "API Key (opcional para Ollama/local)",
        hint: "Armazenada apenas localmente no seu banco SQLite do Gitorade.",
        placeholder: "sk-... / AIza... / sk-ant-...",
        defaultValue: "",
      },
      {
        key: "baseUrl",
        type: "string",
        label: "Base URL (opcional — Ollama ou Custom)",
        hint: "Ex.: http://localhost:11434 (Ollama) ou http://localhost:1234/v1 (LM Studio).",
        placeholder: "http://localhost:11434",
        defaultValue: "",
      },
    ],
    contributes: {},
  },
  {
    id: PLUGIN_DIFF_GUARD,
    name: "Diff Secret & Quality Guard",
    version: "1.0.0",
    description:
      "Escaneia linhas adicionadas no diff em busca de chaves/segredos vazados (AWS, tokens, chaves privadas) e marcações como debugger, console.log e TODO.",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["repo:diff-read", "ui:diff-bar"],
    settingsSchema: [
      {
        key: "checkSecrets",
        type: "boolean",
        label: "Detectar possíveis segredos e tokens",
        hint: "AWS keys, GitHub tokens, OpenAI keys, blocos PRIVATE KEY e senhas literais.",
        defaultValue: true,
      },
      {
        key: "checkDebug",
        type: "boolean",
        label: "Alertar console.log e debugger",
        hint: "Avisa quando instruções de debug são adicionadas no diff.",
        defaultValue: true,
      },
      {
        key: "checkTodos",
        type: "boolean",
        label: "Destacar TODO e FIXME adicionados",
        defaultValue: true,
      },
    ],
    contributes: {},
  },
  {
    id: PLUGIN_DIFF_TOOLS,
    name: "Diff Tools & Search",
    version: "1.0.0",
    description:
      "Adiciona estatísticas (+/-/hunks), busca rápida dentro do diff aberto e botão de copiar patch no visualizador de diff.",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["ui:diff-bar"],
    settingsSchema: [],
    contributes: {},
  },
  {
    id: PLUGIN_REMOTE_HUB,
    name: "Remote Integration Hub",
    version: "1.0.0",
    description:
      "Integra a toolbar e detalhes de commit com GitHub, GitLab, Bitbucket e Azure DevOps (abrir PR/MR da branch, abrir commit no navegador e copiar link).",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["repo:remotes-read", "opener:https", "ui:toolbar", "ui:commit-details"],
    settingsSchema: [],
    contributes: {},
  },
  {
    id: PLUGIN_REPO_INSIGHTS,
    name: "Repository Insights",
    version: "1.0.0",
    description:
      "Painel de estatísticas do repositório no workspace com ranking de contribuidores e distribuição de commits por dia da semana e horário.",
    author: "Gitorade",
    builtin: true,
    defaultEnabled: true,
    permissions: ["repo:history-read", "ui:workspace-panel"],
    settingsSchema: [
      {
        key: "commitSampleLimit",
        type: "select",
        label: "Amostra de commits analisados",
        options: [
          { value: "250", label: "Últimos 250 commits" },
          { value: "500", label: "Últimos 500 commits" },
          { value: "1000", label: "Últimos 1000 commits" },
          { value: "2000", label: "Últimos 2000 commits" },
        ],
        defaultValue: "500",
      },
    ],
    contributes: {
      workspacePanel: "insights",
    },
  },
];
