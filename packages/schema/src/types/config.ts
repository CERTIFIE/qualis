// Configuration (qualis.config.json) and the solution index.
import type { IssueType, Severity, RuleScope } from "./common.js";
import type { DependencySourceId } from "./dependencies.js";
import type { NoDataPolicy, GateCondition } from "./gate.js";

export type ModulePluginReference = string | { module: string; options?: Record<string, unknown> };

export interface ProcessPluginReference {
  command: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
  options?: Record<string, unknown>;
}

export type PluginReference = ModulePluginReference | ProcessPluginReference;

export type RuleSetting =
  | "off"
  | "on"
  | Severity
  | {
    enabled?: boolean;
    severity?: Severity;
    params?: Record<string, number | string | boolean>;
    /** Glob patterns of files where the rule does not apply (e.g. test fixtures). */
    exclude?: string[];
    /** Code the rule applies to; overrides the rule's default. */
    scope?: RuleScope;
  };

export interface QualisConfig {
  $schema?: string;
  project?: { key?: string; name?: string };
  /** `false` in a solution member's file: ignore the settings of the solution's root configuration. */
  extends?: false;
  /** Root folder only: how a folder that contains several projects is analysed. */
  layout?: "project" | "solution";
  /** Root folder only: analyse the folder as a solution, one report per project (implies `layout: "solution"`). */
  solution?: {
    /** Default: the folder name. */
    name?: string;
    /** Member folders relative to this file; globs allowed, a leading `!` excludes. Default: the detected projects. */
    projects?: string[];
  };
  /** Glob patterns of files to analyse, relative to the project root. */
  include?: string[];
  /** Glob patterns of files to skip. */
  exclude?: string[];
  /** Skip files ignored by git (default true). */
  respectGitignore?: boolean;
  /** Language plugins. Defaults to the bundled TypeScript/JavaScript and C# plugins. */
  plugins?: PluginReference[];
  rules?: Record<string, RuleSetting>;
  coverage?: {
    reports?: string[];
    /**
     * Source files that no report mentions: `uncovered` (default) counts their lines
     * of code as not covered, for every language present in the reports; `ignore` leaves them out.
     */
    missingFiles?: "uncovered" | "ignore";
    /** Files not expected to be covered, in addition to the test code. Replaces the default list. */
    exclude?: string[];
  };
  tests?: {
    /**
     * Command lines run in the system shell from the project root before the analysis,
     * one after the other (e.g. `dotnet test`, `npm test`); a failing command is a warning.
     */
    run?: string | string[];
    /** JUnit XML or TRX reports. */
    reports?: string[];
    /** Glob patterns of test code. Replaces the default list. */
    sources?: string[];
  };
  /** Issues of other linters and analyzers, imported from their reports. */
  externalIssues?: {
    /** SARIF 2.1.0 or ESLint JSON reports. */
    reports?: string[];
    /** Issue type per external rule id (`external:<tool>:<rule>`, `*` matches any text). */
    types?: Record<string, IssueType>;
    /** Remediation effort of one issue, in minutes (default 5). */
    effortMinutes?: number;
    /** Import the build error log (SARIF) of each .NET project for its own files (default true). */
    dotnetErrorLogs?: boolean;
  };
  duplication?: { enabled?: boolean; minTokens?: number; minLines?: number; exclude?: string[] };
  /** Known vulnerabilities of the dependencies, from the lockfiles and project files. */
  dependencies?: {
    /** Default true. */
    enabled?: boolean;
    /** Advisory databases to consult (default all: `osv`, `github`, `nvd`). */
    sources?: DependencySourceId[];
    /** Use only the cache, make no network request (default false). */
    offline?: boolean;
    /** Cache folder (default: the user's cache folder, `qualis/advisories`); null disables the cache. */
    cacheDir?: string | null;
    /** Hours a cached answer is used without asking again (default 24). */
    cacheHours?: number;
    /** Time limit of each source, in seconds (default 120). */
    timeoutSeconds?: number;
    /** Package names (globs, e.g. `@acme/*`) never sent to the sources: private packages. */
    exclude?: string[];
    /** Accepted vulnerabilities: listed in the report without an issue. */
    ignore?: { id: string; reason: string; package?: string; until?: string }[];
    /** Packages from a private registry (lockfile `resolved` URL, `.npmrc`, `.yarnrc.yml`): `skip` (default) or `check`. */
    privatePackages?: "skip" | "check";
    /** Folders whose manifests are not checked (default: test, fixture, example, sample and docs folders); `[]` checks all. */
    skipPaths?: string[];
  };
  /** `auto` (default), a git ref, or null to disable new-code detection. */
  newCode?: { reference?: string | null };
  qualityGate?: {
    name?: string;
    conditions?: GateCondition[];
    /** Default for the conditions without data: `ignore`, `warn` (default) or `fail`. */
    onNoData?: NoDataPolicy;
  };
  ratings?: {
    /** Development cost of one line of code, in minutes (default 30). */
    developmentCostMinutesPerLine?: number;
    /** Upper debt-ratio bounds (percent) for ratings A, B, C, D (default [5, 10, 20, 50]). */
    maintainabilityThresholds?: [number, number, number, number];
  };
  output?: {
    dir?: string;
    formats?: ("json" | "sarif")[];
    includeSources?: boolean;
    /** Analyses kept in `<dir>/history`, the latest included (default 20; 0 disables the history). */
    history?: number;
  };
}

/** `.qualis/solution.json`: written in the root folder of a solution analysis; declares membership only. */
export interface SolutionIndex {
  $schema?: string;
  schemaVersion: string;
  name: string;
  /** When the solution was last analysed from its root. */
  analyzedAt?: string;
  members: Array<{
    /** Relative to the solution root, forward slashes. */
    path: string;
    key: string;
    name: string;
    /** The member's latest report, relative to the solution root. */
    report?: string;
  }>;
}
