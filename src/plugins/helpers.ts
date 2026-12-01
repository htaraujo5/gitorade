import type { LinkPatternRule } from "./types";

export const CONVENTIONAL_TYPES = [
  "feat",
  "fix",
  "refactor",
  "docs",
  "chore",
  "test",
  "style",
  "perf",
  "ci",
  "build",
  "revert",
] as const;

export type ConventionalType = (typeof CONVENTIONAL_TYPES)[number];

const CONVENTIONAL_HEADER_RE =
  /^(feat|fix|refactor|docs|chore|test|style|perf|ci|build|revert)(\([a-zA-Z0-9._/-]+\))?!?: .+/;

export function formatConventionalCommit(input: {
  type: string;
  scope?: string;
  breaking?: boolean;
  summary: string;
}): string {
  const cleanType = input.type.trim() || "feat";
  const cleanScope = input.scope?.trim();
  const cleanSummary = input.summary.trim();
  const scopePart = cleanScope ? `(${cleanScope})` : "";
  const bang = input.breaking ? "!" : "";
  return `${cleanType}${scopePart}${bang}: ${cleanSummary}`;
}

export function validateConventionalCommit(message: string): { valid: boolean; firstLine: string } {
  const firstLine = (message.split(/\r?\n/)[0] ?? "").trim();
  if (!firstLine) return { valid: true, firstLine };
  return {
    valid: CONVENTIONAL_HEADER_RE.test(firstLine),
    firstLine,
  };
}

export type AutolinkSegment =
  | { kind: "text"; text: string }
  | { kind: "link"; text: string; url: string };

/** Extract `https://github.com/owner/repo` from common HTTPS or SSH remote URLs. */
export function githubRepoWebBase(remoteUrl: string | null | undefined): string | null {
  if (!remoteUrl) return null;
  const trimmed = remoteUrl.trim();
  const sshMatch = /^git@github\.com:([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/i.exec(trimmed);
  if (sshMatch?.[1]) return `https://github.com/${sshMatch[1]}`;
  const httpsMatch =
    /^https:\/\/github\.com\/([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i.exec(trimmed);
  if (httpsMatch?.[1]) return `https://github.com/${httpsMatch[1]}`;
  return null;
}

export function isSafeHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function extractAutolinks(text: string, rules: LinkPatternRule[]): AutolinkSegment[] {
  if (!text || rules.length === 0) return [{ kind: "text", text }];

  type Match = { start: number; end: number; text: string; url: string };
  const matches: Match[] = [];

  for (const rule of rules) {
    if (!rule.pattern || !rule.urlTemplate) continue;
    let re: RegExp;
    try {
      re = new RegExp(rule.pattern, "g");
    } catch {
      continue;
    }
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(text)) !== null && guard < 100) {
      guard++;
      const matchedText = m[0];
      const captured = m[1] ?? matchedText;
      if (!matchedText) {
        re.lastIndex++;
        continue;
      }
      const url = rule.urlTemplate.replace(/\$1/g, encodeURIComponent(captured));
      if (!isSafeHttpsUrl(url)) continue;
      matches.push({
        start: m.index,
        end: m.index + matchedText.length,
        text: matchedText,
        url,
      });
    }
  }

  if (matches.length === 0) return [{ kind: "text", text }];

  matches.sort((a, b) => a.start - b.start || b.end - a.end);

  const segments: AutolinkSegment[] = [];
  let cursor = 0;
  for (const m of matches) {
    if (m.start < cursor) continue; // skip overlapping match
    if (m.start > cursor) {
      segments.push({ kind: "text", text: text.slice(cursor, m.start) });
    }
    segments.push({ kind: "link", text: m.text, url: m.url });
    cursor = m.end;
  }
  if (cursor < text.length) {
    segments.push({ kind: "text", text: text.slice(cursor) });
  }
  return segments;
}

// ---------- Diff Secret & Quality Guard ----------

export type DiffFindingKind = "secret" | "debug" | "todo";

export type DiffFinding = {
  kind: DiffFindingKind;
  label: string;
  line: number;
  snippet: string;
};

const SECRET_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "AWS Access Key", re: /\bAKIA[0-9A-Z]{16}\b/ },
  { label: "GitHub Token", re: /\bgh[pousr]_[A-Za-z0-9_]{24,}\b/ },
  { label: "OpenAI / API Key", re: /\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/ },
  { label: "Google API Key", re: /\bAIza[0-9A-Za-z_-]{30,}\b/ },
  { label: "Private Key Block", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
  { label: "Bearer Token", re: /\bBearer\s+[A-Za-z0-9._-]{24,}\b/ },
  {
    label: "Hardcoded Secret",
    re: /(?:password|passwd|api_?key|secret_?key|access_?token)\s*[:=]\s*["'][^"']{8,}["']/i,
  },
];

const DEBUG_PATTERNS: { label: string; re: RegExp }[] = [
  { label: "debugger", re: /\bdebugger\b;?/ },
  { label: "console.log", re: /\bconsole\.(?:log|debug|trace)\s*\(/ },
];

const TODO_PATTERN = /\b(TODO|FIXME|HACK|XXX)\b/;

export function scanDiffFindings(
  diffText: string,
  options: { checkSecrets?: boolean; checkDebug?: boolean; checkTodos?: boolean } = {},
): DiffFinding[] {
  const { checkSecrets = true, checkDebug = true, checkTodos = true } = options;
  if (!diffText) return [];

  const findings: DiffFinding[] = [];
  const lines = diffText.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i] ?? "";
    if (!raw.startsWith("+") || raw.startsWith("+++")) continue;
    const content = raw.slice(1);
    const snippet = content.trim().slice(0, 90);

    if (checkSecrets) {
      for (const pat of SECRET_PATTERNS) {
        if (pat.re.test(content)) {
          findings.push({ kind: "secret", label: pat.label, line: i + 1, snippet });
          break;
        }
      }
    }

    if (checkDebug) {
      for (const pat of DEBUG_PATTERNS) {
        if (pat.re.test(content)) {
          findings.push({ kind: "debug", label: pat.label, line: i + 1, snippet });
          break;
        }
      }
    }

    if (checkTodos) {
      const m = TODO_PATTERN.exec(content);
      if (m?.[1]) {
        findings.push({ kind: "todo", label: m[1], line: i + 1, snippet });
      }
    }

    if (findings.length >= 50) break;
  }

  return findings;
}

// ---------- Diff Tools ----------

export type DiffStats = {
  additions: number;
  deletions: number;
  hunks: number;
};

export function computeDiffStats(diffText: string): DiffStats {
  let additions = 0;
  let deletions = 0;
  let hunks = 0;
  if (!diffText) return { additions, deletions, hunks };

  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith("@@")) hunks++;
    else if (line.startsWith("+") && !line.startsWith("+++")) additions++;
    else if (line.startsWith("-") && !line.startsWith("---")) deletions++;
  }
  return { additions, deletions, hunks };
}

// ---------- Remote Integration Hub ----------

export type RemoteHostInfo = {
  provider: "github" | "gitlab" | "bitbucket" | "azure";
  label: string;
  webUrl: string;
  commitUrl: (hash: string) => string;
  compareBranchUrl: (branch: string) => string;
};

const GITHUB_REMOTE_RE =
  /^(?:git@github\.com:|https:\/\/github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i;
const GITLAB_REMOTE_RE =
  /^(?:git@gitlab\.com:|https:\/\/gitlab\.com\/)([A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)+?)(?:\.git)?\/?$/i;
const BITBUCKET_REMOTE_RE =
  /^(?:git@bitbucket\.org:|https:\/\/(?:[^@]+@)?bitbucket\.org\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i;

export function parseRemoteHost(remoteUrl: string | null | undefined): RemoteHostInfo | null {
  if (!remoteUrl) return null;
  const trimmed = remoteUrl.trim();

  const gh = GITHUB_REMOTE_RE.exec(trimmed);
  if (gh?.[1]) {
    const base = `https://github.com/${gh[1]}`;
    return {
      provider: "github",
      label: "GitHub",
      webUrl: base,
      commitUrl: (hash) => `${base}/commit/${encodeURIComponent(hash)}`,
      compareBranchUrl: (branch) => `${base}/compare/${encodeURIComponent(branch)}?expand=1`,
    };
  }

  const gl = GITLAB_REMOTE_RE.exec(trimmed);
  if (gl?.[1]) {
    const base = `https://gitlab.com/${gl[1]}`;
    return {
      provider: "gitlab",
      label: "GitLab",
      webUrl: base,
      commitUrl: (hash) => `${base}/-/commit/${encodeURIComponent(hash)}`,
      compareBranchUrl: (branch) => {
        const src = encodeURIComponent(branch);
        return `${base}/-/merge_requests/new?merge_request%5Bsource_branch%5D=${src}`;
      },
    };
  }

  const bb = BITBUCKET_REMOTE_RE.exec(trimmed);
  if (bb?.[1]) {
    const base = `https://bitbucket.org/${bb[1]}`;
    return {
      provider: "bitbucket",
      label: "Bitbucket",
      webUrl: base,
      commitUrl: (hash) => `${base}/commits/${encodeURIComponent(hash)}`,
      compareBranchUrl: (branch) =>
        `${base}/pull-requests/new?source=${encodeURIComponent(branch)}`,
    };
  }

  return null;
}
