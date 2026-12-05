// Shared vocabulary: issue types, severities, ratings, ranges and rule definitions.
/**
 * Qualis public data contracts.
 *
 * These TypeScript types mirror the JSON Schemas shipped in `schemas/`. The JSON
 * Schemas are normative: tools written in other languages should rely on them.
 */

/**
 * Kind of finding. Each type feeds exactly one quality characteristic.
 * A security hotspot is security-sensitive code that needs a manual review: it
 * is reported and counted, but it does not lower the security rating.
 */
export type IssueType = "bug" | "vulnerability" | "security-hotspot" | "code-smell";

/** Quality characteristics (ISO/IEC 25010 terminology). */
export type Characteristic = "reliability" | "security" | "maintainability";

export type Severity = "blocker" | "critical" | "major" | "minor" | "info";

export type Rating = "A" | "B" | "C" | "D" | "E";

export const ISSUE_TYPES: readonly IssueType[] = ["bug", "vulnerability", "security-hotspot", "code-smell"];

export const SEVERITIES: readonly Severity[] = ["blocker", "critical", "major", "minor", "info"];

export const RATINGS: readonly Rating[] = ["A", "B", "C", "D", "E"];

export const CHARACTERISTIC_BY_TYPE: Readonly<Record<IssueType, Characteristic>> = {
  bug: "reliability",
  vulnerability: "security",
  "security-hotspot": "security",
  "code-smell": "maintainability",
};

/**
 * A range of text inside a file. Lines and columns are 1-based; columns are
 * counted in UTF-16 code units and `endColumn` is exclusive (same convention as
 * SARIF 2.1.0).
 */
export interface TextRange {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
}

/** An authoritative source a rule is derived from. */
export interface Reference {
  /** Publisher, e.g. "MITRE CWE", "OWASP", "MDN Web Docs", "Microsoft Learn", "NIST". */
  publisher: string;
  /** Short identifier when the source has one, e.g. "CWE-95" or "CA5351". */
  id?: string;
  title: string;
  url: string;
}

export interface RuleParameter {
  name: string;
  description: string;
  type: "integer" | "number" | "string" | "boolean";
  default: number | string | boolean;
}

/** Code a rule applies to: production code, test code, or both. */
export type RuleScope = "main" | "test" | "all";

/** Static description of a rule, published by a language plugin. */
export interface RuleDefinition {
  /** Globally unique id in the form `<pluginId>:<key>`, e.g. `typescript:no-eval`. */
  id: string;
  /** Short human readable title. */
  name: string;
  /** Language ids this rule applies to. */
  languages: string[];
  type: IssueType;
  /** Default severity. */
  severity: Severity;
  tags: string[];
  /** Whether the rule runs when the configuration does not mention it. */
  enabledByDefault: boolean;
  /** Estimated remediation effort of one issue, in minutes. */
  effortMinutes: number;
  /** What the rule detects. Plain text; `inline code` in backticks; paragraphs separated by blank lines. */
  description: string;
  /** Why it matters, summarising the referenced sources in the plugin author's own words. */
  rationale: string;
  /** Known limitations and accepted exceptions. */
  exceptions?: string;
  noncompliantExample?: string;
  compliantExample?: string;
  params?: RuleParameter[];
  /** Authoritative sources. At least one is required. */
  references: Reference[];
  /**
   * Ids of rules of other plugins that this rule replaces. While this rule is
   * enabled and its plugin prepared successfully, the superseded rules do not run
   * (unless the configuration enables them explicitly).
   */
  supersedes?: string[];
  /** Default code the rule applies to. When absent: `all` for bugs, `main` for the other types. */
  scope?: RuleScope;
}

export interface LanguageDescriptor {
  /** Stable language id, e.g. `typescript`, `javascript`, `csharp`. */
  id: string;
  name: string;
  /** Lower-case file extensions including the dot, e.g. `.ts`. */
  extensions: string[];
}
