import type { FileAnalysis, PluginManifest, RulePackAnalysis } from "@qualis/schema";
import type { AnalyzeFileRequest, EnabledRule, Logger, PluginFile } from "@qualis/plugin-api";

/** A loaded plugin, whatever its transport. */
export interface PluginHandle {
  readonly manifest: PluginManifest;
  readonly transport: "module" | "process";
  prepare(baseDir: string, files: PluginFile[], rules: EnabledRule[], log: Logger): Promise<void>;
  /** A file analysis for language plugins, issues only for rule packs. */
  analyzeFile(request: AnalyzeFileRequest): Promise<FileAnalysis | RulePackAnalysis>;
  dispose(): Promise<void>;
}
