export { analyze, writeReport, type AnalyzeOptions, type ProgressEvent } from "./analyze.js";
export {
  BUILT_IN_EXCLUDES,
  CONFIG_FILE_NAMES,
  DEFAULT_COVERAGE_EXCLUDES,
  DEFAULT_TEST_SOURCES,
  ConfigError,
  DEFAULT_PLUGINS,
  DEFAULT_QUALITY_GATE,
  findConfigFile,
  findParentConfig,
  isSolutionConfig,
  loadConfig,
  manifestName,
  matchesProjects,
  mergeConfig,
  PROJECT_BUILDING_PLUGINS,
  projectBuilds,
  readConfigFile,
  resolveConfig,
  type LoadConfigOptions,
  type ParentConfig,
  type ResolvedConfig,
} from "./config.js";
export {
  defaultMembers,
  detectProjects,
  hasSeveralProjects,
  parsePnpmWorkspace,
  planLayout,
  projectPatterns,
  readSolutionIndex,
  resolveMembers,
  solutionIndexPath,
  workspacePatterns,
  writeSolutionIndex,
  type LayoutOverride,
  type LayoutPlan,
  type LayoutSource,
  type ProjectCandidate,
  type ProjectDetection,
  type ProjectMarker,
  type SolutionMember,
} from "./projects.js";
export { runShellCommand, type CommandResult, type RunCommandOptions } from "./commands.js";
export {
  coverageMeasures,
  detectCoverageFormat,
  importCoverage,
  parseClover,
  parseCobertura,
  parseGoCover,
  parseJacoco,
  parseLcov,
  parseOpenCover,
} from "./coverage.js";
export { detectDuplications, type CpdInput, type DuplicationResult } from "./duplication.js";
export { externalRuleId, importExternalIssues, type ExternalFinding, type ExternalImport, type ExternalRuleInfo } from "./external.js";
export { discoverFiles } from "./files.js";
export { checkConditions, evaluateGate, GateConfigError } from "./gate.js";
export { detectNewCode, parseUnifiedDiff, type NewCodeDetection } from "./git.js";
export {
  complexityBand,
  debtRatio,
  functionReport,
  halsteadMeasures,
  maintainabilityBand,
  maintainabilityIndex,
  maintainabilityRating,
  severityRating,
} from "./metrics.js";
export { loadPlugin, PluginError, pluginNeedsTrust, shadowedInProject, UntrustedPluginError, type PluginHandle } from "./plugins/host.js";
export { defaultScope, resolveRules } from "./rules.js";
export { toSarif } from "./sarif.js";
export { parseJUnit, parseTrx, testMeasures } from "./tests.js";
export { detectTestRunner, type TestRunnerHint } from "./test-runners.js";
export { validate, type ValidationResult } from "./validation.js";
export { CORE_VERSION } from "./version.js";
export {
  ALL_SOURCES,
  checkDependencies,
  compareVersions,
  defaultCacheDir,
  DEPENDENCY_RULE_ID,
  inGithubRange,
  osvFix,
  parseNpmLock,
  parseNugetLock,
  parsePackagesConfig,
  parsePnpmLock,
  parseProjectAssets,
  parseProjectFile,
  parseYarnLock,
  scanManifests,
  type CheckDependenciesOptions,
  type DependencyCheck,
  type DependencyOptions,
  type FetchLike,
} from "./dependencies/index.js";
