export type { AnalyzeOptions, ProgressEvent } from "./analyze-options.js";
export { Analyzer } from "./analyzer.js";
export { ReportFingerprint } from "./report-fingerprint.js";
export { ProjectBoundary } from "./project-boundary.js";
export { AnalysisInputs, ProjectFiles, ReusableReport } from "./reuse/index.js";
export { ReportWriter } from "./report-writer.js";
export {
  ConfigDefaults,
  ConfigError,
  ConfigFiles,
  ConfigResolver,
  SolutionConfig,
  type LoadConfigOptions,
  type ParentConfig,
  type ResolvedConfig,
} from "./config/index.js";
export {
  ProjectDetector,
  SolutionIndexFile,
  SolutionLayout,
  WorkspacePatterns,
  type LayoutOverride,
  type LayoutPlan,
  type LayoutSource,
  type ProjectCandidate,
  type ProjectDetection,
  type ProjectMarker,
  type SolutionMember,
} from "./projects/index.js";
export type { CommandResult } from "./command-result.js";
export type { RunCommandOptions } from "./run-command-options.js";
export { ShellCommand } from "./shell-command.js";
export {
  CloverReport,
  CoberturaReport,
  CoverageFormat,
  CoverageImport,
  CoverageSummary,
  GoCoverReport,
  JacocoReport,
  LcovReport,
  OpenCoverReport,
  type CoverageData,
  type CoverageImportResult,
  type ParsedCoverage,
} from "./coverage/index.js";
export { DuplicationDetector, type CpdInput, type DuplicationResult } from "./duplication/index.js";
export {
  ExternalReports,
  ExternalRules,
  type ExternalFinding,
  type ExternalImport,
  type ExternalRuleInfo,
} from "./external/index.js";
export { FileDiscovery } from "./file-discovery.js";
export { GateConfigError, QualityGate } from "./gate/index.js";
export { GitIgnore, NewCodeDetector, UnifiedDiff, type NewCodeDetection } from "./git/index.js";
export { FunctionMeasures, IssueRatings } from "./metrics/index.js";
export type { PluginHandle } from "./plugins/plugin-handle.js";
export { PluginFiles } from "./plugins/plugin-files.js";
export { PluginLoader } from "./plugins/plugin-loader.js";
export { UntrustedPluginError } from "./plugins/untrusted-plugin-error.js";
export { PluginError } from "./plugins/plugin-error.js";
export type { LinterConfig, LinterId } from "./linters/linter-config.js";
export { LinterDetector } from "./linters/linter-detector.js";
export { PluginCheck } from "./plugins/plugin-check.js";
export type { PluginCheckFinding, PluginCheckReport } from "./plugins/plugin-check-report.js";
export { RuleResolver } from "./rule-resolver.js";
export type { RuleResolution } from "./rule-resolution.js";
export { SensitiveRules } from "./sensitive/sensitive-rules.js";
export { SourceTextRules } from "./source-text/source-text-rules.js";
export { UncoveredFiles } from "./analysis/uncovered-files.js";
export { SarifExport } from "./sarif-export.js";
export { JunitReport, TestReports, TestSummary, TrxReport } from "./test-reports/index.js";
export { TestRunnerDetector } from "./test-runner-detector.js";
export type { TestRunnerHint } from "./test-runner-hint.js";
export { SchemaValidator } from "./schema-validator.js";
export type { ValidationResult } from "./validation-result.js";
export { CoreVersion } from "./core-version.js";
export {
  DependencyChecker,
  GemfileLock,
  ManifestScanner,
  NpmLock,
  NugetLock,
  PackagesConfig,
  PnpmLock,
  ProjectAssets,
  ProjectFile,
  YarnLock,
  Versions,
  SystemClock,
  type CheckDependenciesOptions,
  type Clock,
  type DependencyCheck,
  type DependencyOptions,
  type FetchLike,
} from "./dependencies/index.js";
export { UnsafeText } from "./unsafe-text.js";
