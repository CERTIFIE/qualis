import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type {
  AnalyzeFileRequest,
  EnabledRule,
  FileAnalysis,
  PluginManifest,
  RuleDefinition,
  RulePackAnalysis,
  PluginFile,
} from "@qualis/plugin-api";
import type { PluginReference } from "@qualis/schema";
import { ExampleFiles } from "./example-files.js";
import type { PluginHandle } from "./plugin-handle.js";
import { PluginLoader } from "./plugin-loader.js";
import type { PluginCheckFinding, PluginCheckReport } from "./plugin-check-report.js";

type Analysis = FileAnalysis | RulePackAnalysis;
type Example = "noncompliant" | "compliant";

/**
 * Checks a plugin against the contract of the language plugin guide, for its author: the host validates the
 * manifest and every result against the schemas; this runs the examples of every rule (the noncompliant one must
 * raise the rule, the compliant one must not) and checks what the schemas cannot say: the measures agree with each
 * other, the issues lie inside the content and belong to the enabled rules, and the same content gives the same
 * result. The plugin is the author's own code: it is trusted.
 */
export class PluginCheck {
  private static readonly SILENT = { log: () => undefined };

  private readonly findings: PluginCheckFinding[] = [];

  constructor(
    private readonly reference: PluginReference,
    private readonly options: { baseDir: string; resolveFrom?: string[] },
  ) {}

  async run(): Promise<PluginCheckReport> {
    let handle: PluginHandle;

    try {
      handle = await PluginLoader.load(this.reference, {
        ...this.options,
        trustProject: true,
        validateModuleResults: true,
        log: PluginCheck.SILENT,
      });
    } catch (error) {
      return {
        findings: [{ level: "error", message: `The plugin cannot be loaded: ${(error as Error).message}` }],
        checked: [],
      };
    }

    const checked: string[] = [];

    try {
      for (const rule of handle.manifest.rules) {
        if (await this.checkRule(handle, rule)) {
          checked.push(rule.id);
        }
      }
    } finally {
      await handle.dispose();
    }

    return { findings: this.findings, checked };
  }

  private report(message: string, level: PluginCheckFinding["level"] = "error"): void {
    this.findings.push({ level, message });
  }

  /**
   * Runs the examples of a rule (the host already checked its id and fields); true when at least one ran. An
   * example may need one file type of the language (JSX in `.tsx`): the noncompliant example is tried with each
   * extension until it raises the rule, and the compliant one uses the same extension.
   */
  private async checkRule(handle: PluginHandle, rule: RuleDefinition): Promise<boolean> {
    const extensions = PluginCheck.extensionsOf(handle.manifest, rule);
    let extension = extensions[0] ?? ".txt";

    if (rule.noncompliantExample === undefined) {
      this.report(`${rule.id}: no noncompliant example to run`, "warning");
    } else {
      for (const candidate of extensions) {
        extension = candidate;

        if (await this.runExample(handle, rule, "noncompliant", candidate, candidate === extensions.at(-1))) {
          break;
        }
      }
    }

    if (rule.compliantExample === undefined) {
      this.report(`${rule.id}: no compliant example to run`, "warning");
    } else {
      await this.runExample(handle, rule, "compliant", extension, true);
    }

    return rule.noncompliantExample !== undefined || rule.compliantExample !== undefined;
  }

  /**
   * Analyses an example twice, as the host would, and checks the result; true when it behaved as its kind says. A
   * noncompliant example that raises nothing is reported only when `last` (no other file type is left to try).
   */
  private async runExample(
    handle: PluginHandle,
    rule: RuleDefinition,
    kind: Example,
    extension: string,
    last: boolean,
  ): Promise<boolean> {
    const code = (kind === "noncompliant" ? rule.noncompliantExample : rule.compliantExample) ?? "";
    const where = `${rule.id} (${kind} example)`;
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-plugin-check-"));
    const contents = ExampleFiles.of(code, `example${extension}`);
    const files = PluginCheck.sourcesOf(handle.manifest, rule, dir, [...contents.keys()]);
    const rules: EnabledRule[] = [
      { id: rule.id, params: Object.fromEntries((rule.params ?? []).map((p) => [p.name, p.default])) },
    ];

    try {
      for (const [name, content] of contents) {
        mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
        writeFileSync(path.join(dir, name), content);
      }

      await handle.prepare(dir, files, rules, PluginCheck.SILENT);
      let raised = false;

      for (const file of files) {
        const analysis = await this.analyzeTwice(handle, where, {
          file,
          content: contents.get(file.path) ?? "",
          rules,
        });

        raised ||= analysis.issues.some((i) => i.ruleId === rule.id);
      }

      if (kind === "noncompliant" && !raised && last) {
        this.report(`${rule.id}: its noncompliant example raises no ${rule.id} issue`);
      } else if (kind === "compliant" && raised) {
        this.report(`${rule.id}: its compliant example raises ${rule.id}`);
      }

      return kind === "noncompliant" ? raised : !raised;
    } catch (error) {
      this.report(`${where}: ${(error as Error).message}`);

      return true;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  /** Analyses a file twice and reports what breaks the contract. */
  private async analyzeTwice(handle: PluginHandle, where: string, request: AnalyzeFileRequest): Promise<Analysis> {
    const first = await handle.analyzeFile(request);
    const second = await handle.analyzeFile(request);

    if (JSON.stringify(first) !== JSON.stringify(second)) {
      this.report(`${where}: the same content gave two different results`);
    }

    for (const problem of PluginCheck.invariants(first, request.content, request.rules)) {
      this.report(`${where}: ${problem}`);
    }

    return first;
  }

  /** The files of an example that are code of the rule's languages: the others, such as a `package.json`, are only there. */
  private static sourcesOf(manifest: PluginManifest, rule: RuleDefinition, dir: string, names: string[]): PluginFile[] {
    const extensions = PluginCheck.extensionsOf(manifest, rule);

    return names
      .filter((name) => names.length === 1 || extensions.includes(path.extname(name)))
      .map((name) => ({
        path: name,
        absolutePath: path.join(dir, name),
        language: PluginCheck.languageOf(manifest, rule, path.extname(name)),
      }));
  }

  /** The extensions of the languages of a rule, in the order the manifest declares them. */
  private static extensionsOf(manifest: PluginManifest, rule: RuleDefinition): string[] {
    const languages = manifest.languages.filter((l) => rule.languages.includes(l.id));

    return (languages.length > 0 ? languages : manifest.languages).flatMap((l) => l.extensions);
  }

  /** The language of a rule that owns an extension. */
  private static languageOf(manifest: PluginManifest, rule: RuleDefinition, extension: string): string {
    const owner = manifest.languages.find((l) => l.extensions.includes(extension) && rule.languages.includes(l.id));

    return owner?.id ?? rule.languages[0] ?? "";
  }

  /** What the schemas cannot check: measures that agree, issues inside the content and of the enabled rules. */
  static invariants(analysis: Analysis, content: string, rules: readonly EnabledRule[]): string[] {
    const lines = content.split(/\r\n|\r|\n/);

    return [
      ...("measures" in analysis ? PluginCheck.measureProblems(analysis) : []),
      ...analysis.issues.flatMap((issue) => {
        const enabled = rules.some((r) => r.id === issue.ruleId);

        return [
          ...(enabled ? [] : [`an issue of ${issue.ruleId}, a rule the request did not enable`]),
          ...PluginCheck.rangeProblems(issue.range, lines).map(
            (p) => `an issue of ${issue.ruleId} is outside the content (${p})`,
          ),
        ];
      }),
    ];
  }

  private static measureProblems(analysis: FileAnalysis): string[] {
    const { measures, codeLines, executableLines, functions } = analysis;
    const problems: string[] = [];

    if (measures.ncloc > measures.lines) {
      problems.push(`ncloc (${measures.ncloc}) is above lines (${measures.lines})`);
    }

    if (measures.commentLines > measures.lines) {
      problems.push(`commentLines (${measures.commentLines}) is above lines (${measures.lines})`);
    }

    problems.push(...PluginCheck.lineProblems(measures, codeLines, executableLines));

    if (functions && functions.length !== measures.functions) {
      problems.push(`functions lists ${functions.length} functions, measures.functions says ${measures.functions}`);
    }

    for (const fn of functions ?? []) {
      if (fn.complexity < 1) {
        problems.push(`function ${fn.name} has complexity ${fn.complexity}, below 1`);
      }
    }

    return problems;
  }

  /** The code and executable lines that disagree with the measures or with each other. */
  private static lineProblems(
    measures: FileAnalysis["measures"],
    codeLines: FileAnalysis["codeLines"],
    executableLines: FileAnalysis["executableLines"],
  ): string[] {
    const problems: string[] = [];

    if (codeLines && codeLines.length !== measures.ncloc) {
      problems.push(`codeLines has ${codeLines.length} lines, ncloc says ${measures.ncloc}`);
    }

    for (const line of codeLines ?? []) {
      if (line < 1 || line > measures.lines) {
        problems.push(`codeLines has line ${line}, outside 1..${measures.lines}`);
      }
    }

    for (const line of executableLines ?? []) {
      if (codeLines && !codeLines.includes(line)) {
        problems.push(`executableLines has line ${line}, which is not in codeLines`);
      }
    }

    return problems;
  }

  /** Why a range does not lie inside the content: an empty list when it does. */
  private static rangeProblems(range: FileAnalysis["issues"][number]["range"], lines: string[]): string[] {
    const { startLine, startColumn, endLine, endColumn } = range;

    if (endLine > lines.length || startLine > lines.length) {
      return [`line ${Math.max(startLine, endLine)} of ${lines.length}`];
    }

    if (endLine < startLine || (endLine === startLine && endColumn < startColumn)) {
      return [`end before start at ${startLine}:${startColumn}`];
    }

    const last = lines[endLine - 1] ?? "";

    return endColumn > last.length + 1 ? [`column ${endColumn} past the end of line ${endLine}`] : [];
  }
}
