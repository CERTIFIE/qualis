import type { GateCondition, IssueType, NoDataPolicy, PluginReference, ProjectTag, RuleSetting } from "@qualis/schema";
import type { DependencyOptions } from "../dependencies/index.js";

/** The configuration of a project with every default applied. */
export interface ResolvedConfig {
  baseDir: string;
  configFile: string | null;
  /** The solution root's configuration file this project inherits from (it is a solution member), if any. */
  inheritedFrom: string | null;
  /** `tags` only when the configuration sets them: otherwise the analysis looks for them. */
  project: { key: string; name: string; tags?: ProjectTag[] };
  include: string[];
  exclude: string[];
  respectGitignore: boolean;
  plugins: PluginReference[];
  rules: Record<string, RuleSetting>;
  coverageReports: string[];
  coverageMissingFiles: "uncovered" | "ignore";
  coverageExclude: string[];
  /** Command lines run in the system shell before the analysis (`tests.run`). */
  testCommands: string[];
  /** Time limit of each `tests.run` command (`tests.timeoutMinutes`). */
  testTimeoutMinutes: number;
  testReports: string[];
  testSources: string[];
  externalIssues: {
    reports: string[];
    types: Record<string, IssueType>;
    effortMinutes: number;
    dotnetErrorLogs: boolean;
  };
  duplication: { enabled: boolean; minTokens: number; minLines: number; exclude: string[] };
  dependencies: DependencyOptions;
  newCodeReference: string | null;
  /** `onNoData` is undefined when the configuration does not set it: `warn`, or `fail` in CI (see AnalyzeOptions). */
  qualityGate: { name: string; conditions: GateCondition[]; onNoData?: NoDataPolicy };
  ratings: { developmentCostMinutesPerLine: number; maintainabilityThresholds: [number, number, number, number] };
  output: { dir: string; formats: ("json" | "sarif")[]; includeSources: boolean; history: number };
}
