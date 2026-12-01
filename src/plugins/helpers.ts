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

export function validateConventionalCommit(message: string): {
  valid: boolean;
  firstLine: string;
} {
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
