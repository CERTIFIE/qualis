import { createHash } from "node:crypto";
import { CHARACTERISTIC_BY_TYPE, type ActiveRule, type Issue, type RuleSetting, type Severity } from "@qualis/schema";
import { DependencyChecker } from "./dependency-checker.js";
import type { DependencyIssue } from "./dependency-issue.js";

export class DependencyIssues {
  /** The languages of the code that uses the packages of an ecosystem. */
  private static readonly LANGUAGES: Readonly<Record<string, readonly string[]>> = {
    npm: ["javascript", "typescript"],
    NuGet: ["csharp"],
    RubyGems: ["ruby"],
  };

  /** The rule under which vulnerable dependencies are reported. */
  static dependencyRule(setting: RuleSetting | undefined, ecosystems: string[]): ActiveRule | null {
    if (setting === "off" || (typeof setting === "object" && setting.enabled === false)) {
      return null;
    }

    const severity: Severity = DependencyIssues.fixedSeverity(setting) ?? "major";

    return {
      id: DependencyChecker.RULE_ID,
      name: "Dependencies should not have known vulnerabilities",
      // The languages whose package ecosystems have vulnerable dependencies.
      languages: [...new Set(ecosystems.flatMap((e) => DependencyIssues.LANGUAGES[e] ?? []))].sort(),
      type: "vulnerability",
      severity,
      tags: ["dependencies", "cve", "supply-chain"],
      enabledByDefault: true,
      effortMinutes: 30,
      description:
        "A package version locked by the project (npm, pnpm or yarn lockfile; NuGet lockfile, restored project or project file; Gemfile.lock) is affected by a published vulnerability. The versions are checked against OSV.dev and the GitHub Advisory Database; NIST NVD confirms the CVEs and gives their CVSS score. The same vulnerability under several ids (CVE, GHSA, OSV) is reported once.\n\nThe severity of each issue follows the vulnerability: critical → critical, high → major, medium → minor, low → info; unknown → major; a malicious package is a blocker. A severity set for this rule in the configuration applies to all of them.",
      rationale:
        "Using components with known vulnerabilities is one of the most common causes of breaches (OWASP Top 10, A06:2021 Vulnerable and Outdated Components). Upgrading to the fixed version named in the issue, or replacing the package, removes the exposure; a vulnerability that does not apply can be accepted with a reason in `dependencies.ignore`.",
      exceptions:
        "A vulnerability may not be reachable from the project's code; accept it in `dependencies.ignore` with a reason and an expiry date. Packages without a lockfile entry (a `package.json` without lockfile, a Gemfile without Gemfile.lock, a NuGet version range) are not checked and are listed in the diagnostics.",
      references: [
        {
          publisher: "OWASP",
          id: "A06:2021",
          title: "Vulnerable and Outdated Components",
          url: "https://owasp.org/Top10/A06_2021-Vulnerable_and_Outdated_Components/",
        },
        {
          publisher: "MITRE",
          id: "CWE-1395",
          title: "Dependency on Vulnerable Third-Party Component",
          url: "https://cwe.mitre.org/data/definitions/1395.html",
        },
        { publisher: "OSV", id: "osv.dev", title: "OSV: open source vulnerability database", url: "https://osv.dev/" },
        {
          publisher: "GitHub",
          id: "advisories",
          title: "GitHub Advisory Database",
          url: "https://github.com/advisories",
        },
        { publisher: "NIST", id: "NVD", title: "National Vulnerability Database", url: "https://nvd.nist.gov/" },
      ],
      plugin: "dependencies",
      defaultSeverity: "major",
      paramValues: {},
      scope: "all",
    };
  }

  /** Report issues of the vulnerable dependencies. */
  static toIssues(
    found: DependencyIssue[],
    rule: ActiveRule,
    setting: RuleSetting | undefined,
    changed: Map<string, number[] | "all"> | null,
  ): Issue[] {
    const fixedSeverity = DependencyIssues.fixedSeverity(setting);

    return found.map((d) => {
      const lines = changed?.get(d.path);
      const v = d.vulnerability;

      return {
        id: createHash("sha256").update(`${rule.id}\0${d.key}`).digest("hex").slice(0, 20),
        ruleId: rule.id,
        type: rule.type,
        characteristic: CHARACTERISTIC_BY_TYPE[rule.type],
        severity: fixedSeverity ?? d.severity,
        message: d.message,
        path: d.path,
        range: { startLine: d.line, startColumn: 1, endLine: d.line, endColumn: 1 },
        effortMinutes: rule.effortMinutes,
        tags: [...rule.tags, ...v.aliases.filter((a) => /^(CVE|GHSA)-/.test(a)), ...(v.cwes ?? [])],
        isNew: lines === "all" || (Array.isArray(lines) && lines.includes(d.line)),
      };
    });
  }

  /** The severity a rule setting fixes (`"minor"`, `{ severity: "minor" }`); undefined when it fixes none. */
  private static fixedSeverity(setting: RuleSetting | undefined): Severity | undefined {
    if (typeof setting === "object") {
      return setting.severity;
    }

    return setting === undefined || setting === "on" || setting === "off" ? undefined : setting;
  }
}
