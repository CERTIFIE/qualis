// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.
import type { ActiveRule } from "./active-rule.js";
import type { AnalysisParameters } from "./analysis-parameters.js";
import type { AnalysisPhase } from "./analysis-phase.js";
import type { DependencyReport } from "./dependency-report.js";
import type { Diagnostic } from "./diagnostic.js";
import type { DuplicationGroup } from "./duplication-group.js";
import type { EnvironmentReport } from "./environment-report.js";
import type { FileReport } from "./file-report.js";
import type { Issue } from "./issue.js";
import type { MissingData } from "./missing-data.js";
import type { NewCodeInfo } from "./new-code-info.js";
import type { NewCodeMeasures } from "./new-code-measures.js";
import type { NewCodeStatus } from "./new-code-status.js";
import type { OverallMeasures } from "./overall-measures.js";
import type { PluginInfo } from "./plugin-info.js";
import type { QualityGateResult } from "./quality-gate-result.js";
import type { ReportFingerprint } from "./report-fingerprint.js";
import type { TestSuite } from "./test-suite.js";
import type { VcsInfo } from "./vcs-info.js";

export interface Report {
  $schema?: string;
  schemaVersion: string;
  tool: {
    name: "qualis";
    version: string;
    plugins: PluginInfo[];
  };
  project: {
    key: string;
    name: string;
    /**
     * What the project is made of.
     *
     * Items: What a project is made of. `api` is for a server that programs of others can call, not only its own pages.
     */
    tags?: ("frontend" | "backend" | "api" | "database")[];
    /**
     * The file that shows each tag the analysis found, relative to the project; a tag of the configuration has none.
     */
    tagFiles?: {
      [k: string]: string;
    };
  };
  analysis: {
    id: string;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
    /**
     * Time spent in each phase of the analysis, in the order they ran.
     */
    phases?: AnalysisPhase[];
    vcs: null | VcsInfo;
    newCode: null | NewCodeInfo;
    parameters?: AnalysisParameters;
    newCodeStatus?: NewCodeStatus;
    /**
     * Set for each of measures.overall.tests and measures.overall.coverage that is null: why, and how to get the data.
     */
    missingData?: {
      tests?: MissingData;
      coverage?: MissingData;
    };
  };
  qualityGate: QualityGateResult;
  measures: {
    overall: OverallMeasures;
    newCode: null | NewCodeMeasures;
  };
  files: FileReport[];
  issues: Issue[];
  rules: ActiveRule[];
  duplications: DuplicationGroup[];
  tests: null | {
    reports: string[];
    suites: TestSuite[];
  };
  coverageReports: string[];
  /**
   * External issue reports that were imported (`externalIssues.reports`).
   */
  externalIssueReports?: string[];
  dependencies?: DependencyReport;
  environment?: EnvironmentReport;
  fingerprint?: ReportFingerprint;
  diagnostics: Diagnostic[];
}
