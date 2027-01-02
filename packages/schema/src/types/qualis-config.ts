// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { DependencySourceId } from "./dependency-source-id.js";
import type { GateCondition } from "./gate-condition.js";
import type { PluginReference } from "./plugin-reference.js";
import type { RuleSetting } from "./rule-setting.js";

export interface QualisConfig {
  $schema?: string;
  project?: {
    key?: string;
    name?: string;
    /**
     * What the project is made of, in place of what the analysis finds.
     *
     * Items: What a project is made of. `api` is for a server that programs of others can call, not only its own pages.
     */
    tags?: ("frontend" | "backend" | "api" | "database")[];
  };
  /**
   * false in a solution member's file: ignore the settings of the solution's root configuration.
   */
  extends?: false;
  /**
   * Root folder only: how a folder that contains several projects is analysed. `project`: one report for the whole folder; `solution`: one report per project (see `solution`).
   */
  layout?: "project" | "solution";
  /**
   * Root folder only: analyse the folder as a solution, one report per project. Implies layout "solution".
   */
  solution?: {
    /**
     * Solution name (default: the folder name).
     */
    name?: string;
    /**
     * Member folders relative to this file, globs allowed (packages/*); a leading ! excludes. Default: the projects Qualis detects.
     */
    projects?: string[];
  };
  /**
   * Glob patterns of files to analyse (default: everything).
   */
  include?: string[];
  /**
   * Glob patterns of files to skip, added to the built-in exclusions.
   */
  exclude?: string[];
  respectGitignore?: boolean;
  /**
   * Language plugins. Replaces the default list (bundled TypeScript/JavaScript and C# plugins).
   */
  plugins?: PluginReference[];
  rules?: {
    [k: string]: RuleSetting;
  };
  coverage?: {
    /**
     * Glob patterns of coverage reports: LCOV, Cobertura XML, OpenCover XML, JaCoCo XML, Clover XML or Go coverage profiles.
     */
    reports?: string[];
    /**
     * Source files that no coverage report mentions: count their lines of code as not covered (for languages present in the reports), or ignore them.
     */
    missingFiles?: "uncovered" | "ignore";
    /**
     * Glob patterns of files not expected to be covered, in addition to the test code (`tests.sources`). Replaces the default list (declaration and configuration files).
     */
    exclude?: string[];
  };
  tests?: {
    /**
     * Command lines run in the system shell (`/bin/sh` on Unix, `cmd.exe` on Windows) from the project root before the analysis, one after the other, typically to produce the test and coverage reports (e.g. `dotnet test`, `npm test`, `pytest`). A command that fails is reported as a warning and the analysis goes on. `qualis analyze --no-run-tests` skips them.
     */
    run?: string | string[];
    /**
     * Time limit of each `tests.run` command, in minutes (default 60). A command still running then is stopped with every process it started, and reported as a warning; the analysis goes on.
     */
    timeoutMinutes?: number;
    /**
     * Glob patterns of JUnit XML or TRX reports.
     */
    reports?: string[];
    /**
     * Glob patterns of test code. Test files are analysed and listed, but excluded from size, complexity, duplication and coverage measures; rules apply to them according to their scope. Replaces the default list.
     */
    sources?: string[];
  };
  /**
   * Issues reported by other linters and analyzers, imported from their report files.
   */
  externalIssues?: {
    /**
     * Glob patterns of SARIF 2.1.0 or ESLint JSON (`eslint -f json`) reports.
     */
    reports?: string[];
    /**
     * Issue type per external rule id (`external:<tool>:<rule>`); `*` matches any text. Rules not listed are code smells, or security hotspots when the tool tags them as security findings.
     */
    types?: {
      [k: string]: "bug" | "vulnerability" | "security-hotspot" | "code-smell";
    };
    /**
     * Remediation effort of one external issue, in minutes.
     */
    effortMinutes?: number;
    /**
     * Import the build error log (SARIF) of each .NET project: the `ErrorLog` declared in the project file or its Directory.Build.props, otherwise the *.sarif files of the project folder. Only the compiler runs are read, and only for the files of that project.
     */
    dotnetErrorLogs?: boolean;
  };
  duplication?: {
    enabled?: boolean;
    minTokens?: number;
    minLines?: number;
    exclude?: string[];
  };
  /**
   * Known vulnerabilities of the dependencies: the package versions of the lockfiles (npm, pnpm, yarn, NuGet, RubyGems) and .NET project files, checked against OSV.dev, the GitHub Advisory Database and NIST NVD. Every source that cannot be reached is reported as a warning.
   */
  dependencies?: {
    /**
     * Check the dependencies.
     */
    enabled?: boolean;
    /**
     * Advisory databases to consult. NVD confirms the CVEs found by the other two and adds their CVSS score.
     */
    sources?: DependencySourceId[];
    /**
     * Use only the cache, make no network request; packages not in the cache are reported as not checked.
     */
    offline?: boolean;
    /**
     * Cache folder, relative to the project root (default: the user's cache folder, qualis/advisories); null disables the cache.
     */
    cacheDir?: string | null;
    /**
     * Hours a cached answer is used without asking the source again.
     */
    cacheHours?: number;
    /**
     * Time limit of each source, in seconds.
     */
    timeoutSeconds?: number;
    /**
     * Package names (globs, e.g. `@acme/*`) never sent to the sources: private packages.
     */
    exclude?: string[];
    /**
     * Accepted vulnerabilities: listed in the report, without an issue.
     */
    ignore?: {
      /**
       * CVE, GHSA or OSV id.
       */
      id: string;
      /**
       * Why it is accepted.
       */
      reason: string;
      /**
       * Only for this package (default: any).
       */
      package?: string;
      /**
       * Expiry date (YYYY-MM-DD); after it the vulnerability is reported again.
       */
      until?: string;
    }[];
    /**
     * Packages served by a private registry (a `resolved` URL of the lockfile that is not the public npm registry, or the registry that `.npmrc` or `.yarnrc.yml` sets for their scope). `skip` never sends their names to the advisory databases and lists them in a note; `check` sends them like the others.
     */
    privatePackages?: "skip" | "check";
    /**
     * Globs of folders whose lockfiles are not the project's dependencies and are not checked; a note lists the lockfiles left out. Default: test, tests, __tests__, fixtures, __fixtures__, testdata, example(s), sample(s) and docs folders. `[]` checks every lockfile.
     */
    skipPaths?: string[];
  };
  newCode?: {
    reference?: string | null;
  };
  qualityGate?: {
    name?: string;
    conditions?: GateCondition[];
    /**
     * Default for the conditions: what a condition without data does: ignore (no-data, silent), warn (no-data and a warning; default) or fail (fails the gate). Conditions that do not apply (no new code on the reference branch, new code disabled) are never failed.
     */
    onNoData?: "ignore" | "warn" | "fail";
  };
  ratings?: {
    developmentCostMinutesPerLine?: number;
    /**
     * @minItems 4
     * @maxItems 4
     */
    maintainabilityThresholds?: number[];
  };
  output?: {
    dir?: string;
    formats?: ("json" | "sarif")[];
    includeSources?: boolean;
    /**
     * Analyses kept in <dir>/history, the latest included; 0 disables the history.
     */
    history?: number;
  };
}
