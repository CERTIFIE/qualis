// Plugin manifests and the results a plugin returns for each file.
import type { TextRange, RuleDefinition, LanguageDescriptor } from "./common.js";

/**
 * `language`: owns the files with its extensions and returns issues and measures.
 * `rule-pack`: adds rules (issues only) to files of languages owned by language plugins.
 */
export type PluginKind = "language" | "rule-pack";

/** Identity and capabilities of a plugin. */
export interface PluginManifest {
  /** Plugin API version implemented by the plugin. */
  apiVersion: 1;
  /** Defaults to `language`. */
  kind?: PluginKind;
  /** Stable plugin id, lower-case, used as rule id prefix. */
  id: string;
  name: string;
  version: string;
  description?: string;
  homepage?: string;
  languages: LanguageDescriptor[];
  rules: RuleDefinition[];
}

/** Size and complexity measures of a single file, computed by its plugin. */
export interface FileMeasures {
  /** Physical lines. A trailing line break does not start a new line. */
  lines: number;
  /** Non-comment lines of code: lines containing at least one token that is not a comment. */
  ncloc: number;
  /** Lines containing comment text. */
  commentLines: number;
  functions: number;
  classes: number;
  statements: number;
  /** McCabe cyclomatic complexity (sum over the file). */
  complexity: number;
  /** Cognitive complexity (sum over the file). */
  cognitiveComplexity: number;
}

export interface SecondaryLocation {
  range: TextRange;
  message?: string;
}

/** An issue as reported by a plugin, before the core enriches it. */
export interface PluginIssue {
  ruleId: string;
  message: string;
  range: TextRange;
  secondaryLocations?: SecondaryLocation[];
  /** Overrides the rule's `effortMinutes` for this issue. */
  effortMinutes?: number;
}

/** A token used for duplication detection. */
export interface CpdToken {
  /** Normalised token text. Two tokens are equal when their images are equal. */
  image: string;
  startLine: number;
  endLine: number;
}

export interface PluginDiagnostic {
  level: "error" | "warning" | "info";
  message: string;
}

/** Raw Halstead counts (M. H. Halstead, Elements of Software Science, 1977). */
export interface HalsteadCounts {
  /** n1: number of distinct operators. */
  distinctOperators: number;
  /** n2: number of distinct operands. */
  distinctOperands: number;
  /** N1: total occurrences of operators. */
  totalOperators: number;
  /** N2: total occurrences of operands. */
  totalOperands: number;
}

/** Measures of one function-like element (function, method, constructor, accessor, lambda). */
export interface FunctionMetrics {
  /** Display name, e.g. `UserService.save` or `<anonymous>`. */
  name: string;
  kind: "function" | "method" | "constructor" | "accessor" | "lambda" | "local-function";
  range: TextRange;
  ncloc: number;
  parameters: number;
  complexity: number;
  cognitiveComplexity: number;
  /** Deepest nesting of control structures inside the body (0 = flat). */
  maxNestingDepth: number;
  halstead?: HalsteadCounts;
}

/** Result of a rule pack for one file. */
export interface RulePackAnalysis {
  issues: PluginIssue[];
  diagnostics?: PluginDiagnostic[];
}

export interface FileAnalysis {
  issues: PluginIssue[];
  measures: FileMeasures;
  /** Per-function measures. Optional, but required for function statistics and the maintainability index. */
  functions?: FunctionMetrics[];
  /** Halstead counts of the whole file. */
  halstead?: HalsteadCounts;
  /** Line numbers (1-based) that contain code. Used for new-code measures. */
  codeLines?: number[];
  /**
   * Lines a coverage tool would count as executable (statements, initializers).
   * Used as the lines to cover of files missing from the coverage reports; `codeLines` otherwise.
   */
  executableLines?: number[];
  /** Token stream for duplication detection, in source order. Omit to skip the file. */
  cpdTokens?: CpdToken[];
  diagnostics?: PluginDiagnostic[];
}
