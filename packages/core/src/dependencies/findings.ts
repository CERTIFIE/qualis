// Vulnerabilities of a project and the issues they raise, with the accepted ones (dependencies.ignore) marked.
import type { DependencyVulnerability } from "@qualis/schema";
import { compareStrings } from "../paths.js";
import { ISSUE_SEVERITY, mergeAdvisories, message, SEVERITY_RANK } from "./advisories.js";
import type { DependencyIssue, DependencyNote, DependencyOptions } from "./check-model.js";
import type { PackageEntry } from "./packages.js";
import type { PackageAdvisories } from "./source-queries.js";
import type { NvdRecord } from "./sources.js";
import { compareVersions } from "./versions.js";

export interface FindingsInput {
  perPackage: PackageAdvisories[];
  byKey: Map<string, PackageEntry>;
  nvd: Map<string, NvdRecord>;
  options: DependencyOptions;
  now: Date;
  notes: DependencyNote[];
}

export interface Findings {
  vulnerabilities: DependencyVulnerability[];
  issues: DependencyIssue[];
}

/** Marks the vulnerability as accepted when a dependencies.ignore entry matches it and has not expired. */
function applyIgnore(v: DependencyVulnerability, input: FindingsInput, usedIgnores: Set<number>): void {
  const { options, now, notes } = input;
  const ruleIndex = options.ignore.findIndex((r) => v.aliases.includes(r.id) && (!r.package || r.package.toLowerCase() === v.package.toLowerCase()));
  const rule = options.ignore[ruleIndex];

  if (!rule) {
    return;
  }

  usedIgnores.add(ruleIndex);

  if (rule.until && new Date(rule.until) < now) {
    notes.push({ level: "warning", message: `dependencies.ignore of ${rule.id} expired on ${rule.until}: ${v.package} ${v.version} is reported again` });
  } else {
    v.ignored = { reason: rule.reason, ...(rule.until && { until: rule.until }) };
    notes.push({ level: "info", message: `${v.id} on ${v.package} ${v.version} is accepted (dependencies.ignore): ${rule.reason}` });
  }
}

export function buildFindings(input: FindingsInput): Findings {
  const vulnerabilities: DependencyVulnerability[] = [];
  const issues: DependencyIssue[] = [];
  const usedIgnores = new Set<number>();

  for (const { pkg, key, groups } of input.perPackage) {
    const locations = input.byKey.get(key)!.locations;

    for (const group of groups) {
      const v: DependencyVulnerability = { ...mergeAdvisories(group, pkg, input.nvd), locations };

      applyIgnore(v, input, usedIgnores);
      vulnerabilities.push(v);

      if (v.ignored) {
        continue;
      }

      for (const loc of locations) {
        issues.push({
          path: loc.path,
          line: loc.line,
          severity: v.malicious ? "blocker" : ISSUE_SEVERITY[v.severity],
          message: message(v),
          key: `${loc.path}\0${v.ecosystem}:${v.package}@${v.version}\0${v.id}`,
          vulnerability: v,
        });
      }
    }
  }

  for (const [i, r] of input.options.ignore.entries()) {
    if (!usedIgnores.has(i)) {
      input.notes.push({ level: "info", message: `dependencies.ignore of ${r.id} matches no vulnerability found: it can be removed` });
    }
  }

  vulnerabilities.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || compareStrings(a.package, b.package) || compareVersions(a.version, b.version) || compareStrings(a.id, b.id));

  return { vulnerabilities, issues };
}
