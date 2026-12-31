import type { FileAnalysis, PluginManifest, RulePackAnalysis } from "@qualis/schema";
import type { AnalyzeFileRequest, EnabledRule, Logger, PluginFile, QualisPlugin } from "@qualis/plugin-api";
import { PluginChecks } from "./plugin-checks.js";
import type { PluginHandle } from "./plugin-handle.js";

/** A plugin loaded as a module and called in the process of Qualis. */
export class ModulePlugin implements PluginHandle {
  readonly transport = "module" as const;
  readonly manifest: PluginManifest;

  constructor(
    private readonly plugin: QualisPlugin,
    private readonly options: Record<string, unknown>,
    private readonly validateResults: boolean,
  ) {
    this.manifest = PluginChecks.manifest(
      {
        apiVersion: plugin.apiVersion,
        ...(plugin.kind !== undefined && { kind: plugin.kind }),
        id: plugin.id,
        name: plugin.name,
        version: plugin.version,
        ...(plugin.description !== undefined && { description: plugin.description }),
        ...(plugin.homepage !== undefined && { homepage: plugin.homepage }),
        languages: plugin.languages,
        rules: plugin.rules,
      },
      plugin.id,
    );
  }

  async prepare(baseDir: string, files: PluginFile[], rules: EnabledRule[], log: Logger): Promise<void> {
    await this.plugin.prepare?.({ baseDir, files, options: this.options, rules, log });
  }

  async analyzeFile(request: AnalyzeFileRequest): Promise<FileAnalysis | RulePackAnalysis> {
    const result = await this.plugin.analyzeFile(request);

    return this.validateResults
      ? PluginChecks.fileAnalysis(result, this.manifest.id, request.file.path, PluginChecks.kindOf(this.manifest))
      : result;
  }

  async dispose(): Promise<void> {
    await this.plugin.dispose?.();
  }
}
