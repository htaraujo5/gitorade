import { describe, expect, it } from "vitest";
import {
  computeDiffStats,
  extractAutolinks,
  formatConventionalCommit,
  githubRepoWebBase,
  isSafeHttpsUrl,
  parseRemoteHost,
  scanDiffFindings,
  validateConventionalCommit,
} from "./helpers";

describe("plugin helpers", () => {
  it("formats and validates Conventional Commits", () => {
    const msg = formatConventionalCommit({
      type: "feat",
      scope: "themes",
      breaking: false,
      summary: "add Ubuntu Yaru preset",
    });
    expect(msg).toBe("feat(themes): add Ubuntu Yaru preset");
    expect(validateConventionalCommit(msg).valid).toBe(true);

    const breaking = formatConventionalCommit({
      type: "refactor",
      breaking: true,
      summary: "replace CSS variables",
    });
    expect(breaking).toBe("refactor!: replace CSS variables");
    expect(validateConventionalCommit(breaking).valid).toBe(true);

    expect(validateConventionalCommit("update stuff").valid).toBe(false);
    expect(validateConventionalCommit("").valid).toBe(true);
  });

  it("detects GitHub web base from SSH and HTTPS remotes", () => {
    expect(githubRepoWebBase("git@github.com:htaraujo5/gitorade.git")).toBe(
      "https://github.com/htaraujo5/gitorade",
    );
    expect(githubRepoWebBase("https://github.com/htaraujo5/gitorade.git")).toBe(
      "https://github.com/htaraujo5/gitorade",
    );
    expect(githubRepoWebBase("https://gitlab.com/org/repo.git")).toBeNull();
  });

  it("extracts safe HTTPS autolinks and blocks unsafe protocols", () => {
    expect(isSafeHttpsUrl("https://github.com/a/b/issues/1")).toBe(true);
    expect(isSafeHttpsUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpsUrl("http://insecure.example.com")).toBe(false);

    const segs = extractAutolinks("Fix crash on #42 and PROJ-99", [
      {
        id: "gh",
        label: "GitHub",
        pattern: "#(\\d+)",
        urlTemplate: "https://github.com/htaraujo5/gitorade/issues/$1",
      },
      {
        id: "jira",
        label: "Jira",
        pattern: "\\b(PROJ-\\d+)\\b",
        urlTemplate: "https://acme.atlassian.net/browse/$1",
      },
      {
        id: "evil",
        label: "Evil",
        pattern: "(crash)",
        urlTemplate: "javascript:alert('$1')",
      },
    ]);

    expect(segs).toEqual([
      { kind: "text", text: "Fix crash on " },
      { kind: "link", text: "#42", url: "https://github.com/htaraujo5/gitorade/issues/42" },
      { kind: "text", text: " and " },
      { kind: "link", text: "PROJ-99", url: "https://acme.atlassian.net/browse/PROJ-99" },
    ]);
  });

  it("scans added diff lines for secrets, debug statements, and TODOs", () => {
    const diff = [
      "@@ -1,3 +1,5 @@",
      "-const oldKey = 'AKIA1234567890ABCDEF';",
      "+const awsKey = 'AKIA1234567890ABCDEF';",
      "+console.log('debug');",
      "+// TODO: clean up",
    ].join("\n");

    const findings = scanDiffFindings(diff);
    expect(findings.map((f) => f.kind)).toEqual(["secret", "debug", "todo"]);

    const stats = computeDiffStats(diff);
    expect(stats).toEqual({ additions: 3, deletions: 1, hunks: 1 });
  });

  it("parses GitHub, GitLab, and Bitbucket remote URLs", () => {
    const gh = parseRemoteHost("git@github.com:htaraujo5/gitorade.git");
    expect(gh?.provider).toBe("github");
    expect(gh?.commitUrl("abc123")).toBe("https://github.com/htaraujo5/gitorade/commit/abc123");
    expect(gh?.compareBranchUrl("feat/ai")).toBe(
      "https://github.com/htaraujo5/gitorade/compare/feat%2Fai?expand=1",
    );

    const gl = parseRemoteHost("https://gitlab.com/team/sub/app.git");
    expect(gl?.provider).toBe("gitlab");
    expect(gl?.commitUrl("deadbeef")).toBe("https://gitlab.com/team/sub/app/-/commit/deadbeef");

    const bb = parseRemoteHost("git@bitbucket.org:org/repo.git");
    expect(bb?.provider).toBe("bitbucket");
    expect(bb?.commitUrl("1234")).toBe("https://bitbucket.org/org/repo/commits/1234");
  });
});
