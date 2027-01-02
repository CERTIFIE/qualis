import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  definePlugin,
  LineIndex,
  PLUGIN_API_VERSION,
  RuleRunner,
  Suppressions,
  type AnalyzeFileRequest,
  type FileAnalysis,
  type LanguagePlugin,
  type PluginIssue,
  type PrepareContext,
} from "@qualis/plugin-api";
import { compilerHost } from "./compiler-host.js";
import { executableLines } from "./executable-lines.js";
import { halstead } from "./halstead.js";
import { ProjectFacts } from "./project.js";
import { RULES } from "./rules.js";
import { toIssue, type Rule, type RuleContext } from "./rules/context.js";
import { collectImports } from "./rules/imports.js";
import { analyzeStructure } from "./structure.js";
import { syntaxErrors } from "./syntax-errors.js";
import { codeAndCommentLines, collectComments, collectLeaves, cpdTokens } from "./tokens.js";

export { RULES };

const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const SCRIPT_KINDS: Record<string, ts.ScriptKind> = {
  ".ts": ts.ScriptKind.TS,
  ".mts": ts.ScriptKind.TS,
  ".cts": ts.ScriptKind.TS,
  ".tsx": ts.ScriptKind.TSX,
  ".js": ts.ScriptKind.JS,
  ".mjs": ts.ScriptKind.JS,
  ".cjs": ts.ScriptKind.JS,
  ".jsx": ts.ScriptKind.JSX,
};

function scriptKind(file: string): ts.ScriptKind {
  const lower = file.toLowerCase();

  return Object.entries(SCRIPT_KINDS).find(([ext]) => lower.endsWith(ext))?.[1] ?? ts.ScriptKind.TS;
}

/**
 * How imports are resolved when the configuration does not say it, as in a `tsconfig.json` that only references others.
 * TypeScript would then look for no package in `node_modules`, and the types that come from packages would be unknown.
 */
function modules({ module, moduleResolution }: ts.CompilerOptions): ts.CompilerOptions {
  return module === undefined && moduleResolution === undefined
    ? { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler }
    : {};
}

/** Compiler options of the project (tsconfig.json when present), adjusted for analysis. */
function compilerOptions(baseDir: string, tsconfig: string | undefined): ts.CompilerOptions {
  let options: ts.CompilerOptions = {};
  const configPath = tsconfig ? path.resolve(baseDir, tsconfig) : path.join(baseDir, "tsconfig.json");

  if (existsSync(configPath)) {
    const read = ts.readConfigFile(configPath, (file) => ts.sys.readFile(file));

    if (!read.error) {
      options = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(configPath)).options;
    }
  }

  return {
    ...options,
    ...modules(options),
    target: options.target ?? ts.ScriptTarget.ESNext,
    jsx: options.jsx ?? ts.JsxEmit.Preserve,
    allowJs: true,
    checkJs: false,
    noEmit: true,
    skipLibCheck: true,
    incremental: false,
    composite: false,
    noUnusedLocals: true,
    noUnusedParameters: false,
  };
}

/** The first errors of the syntax, which leave a file partly understood. */
function syntaxWarnings(sf: ts.SourceFile, lines: LineIndex): NonNullable<FileAnalysis["diagnostics"]> {
  return syntaxErrors(sf)
    .slice(0, 5)
    .map((d) => ({
      level: "warning" as const,
      message: `Syntax error at line ${lines.lineOf(d.start ?? 0)}: ${ts.flattenDiagnosticMessageText(d.messageText, " ")}`,
    }));
}

/** Calls `visit` on every node of a file, each before those inside it. */
function visitAll(sf: ts.SourceFile, visit: (node: ts.Node) => void): void {
  const each = (node: ts.Node) => {
    visit(node);
    ts.forEachChild(node, each);
  };

  each(sf);
}

function programOf({ baseDir, files }: PrepareContext, tsconfig: string | undefined): ts.Program {
  const options = compilerOptions(baseDir, tsconfig);

  return ts.createProgram({
    rootNames: files.map((f) => f.absolutePath),
    options,
    host: compilerHost(options, baseDir),
  });
}

interface State {
  project: ProjectFacts;
  program: ts.Program | undefined;
  checker: ts.TypeChecker | undefined;
}

function createPlugin(): LanguagePlugin {
  const state: State = { project: new ProjectFacts([], undefined), program: undefined, checker: undefined };

  const prepare = (ctx: PrepareContext) => {
    const options = ctx.options as { typeCheck?: boolean; tsconfig?: string };

    if (options.typeCheck === false) {
      return;
    }

    try {
      state.program = programOf(ctx, options.tsconfig);
      state.checker = state.program.getTypeChecker();

      state.project = new ProjectFacts(
        ctx.files.map((file) => file.absolutePath),
        state.program,
      );
    } catch (error) {
      state.program = undefined;
      state.checker = undefined;
      ctx.log.log("warning", `Type information unavailable, type-aware rules are skipped: ${(error as Error).message}`);
    }
  };

  const analyzeFile = (request: AnalyzeFileRequest): FileAnalysis => {
    const { file, content } = request;
    let sf = state.program?.getSourceFile(file.absolutePath);
    let checker = state.checker;

    if (sf?.text !== content) {
      sf = ts.createSourceFile(file.absolutePath, content, ts.ScriptTarget.Latest, true, scriptKind(file.path));
      checker = undefined;
    }

    const lines = new LineIndex(sf.text);
    const leaves = collectLeaves(sf);
    const comments = collectComments(sf, leaves, lines);
    const { code, comment } = codeAndCommentLines(sf, leaves, comments, lines);
    const structure = analyzeStructure({ sf, leaves, codeLines: code, lines });
    const { functions, ...totals } = structure;
    const measures = {
      lines: lines.lineCount,
      ncloc: code.size,
      commentLines: comment.size,
      functions: functions.length,
      ...totals,
    };

    const suppressions = Suppressions.parse(comments);
    const issues: PluginIssue[] = [];
    const semanticDiagnostics =
      checker && state.program && request.rules.some((r) => r.id === "typescript:unused-declaration")
        ? state.program.getSemanticDiagnostics(sf)
        : [];
    const imports = collectImports(sf);
    const context = (rule: Rule, params: RuleContext["params"]): RuleContext => ({
      sf,
      checker,
      project: state.project,
      params,
      lines,
      comments,
      functions,
      measures,
      imports,
      semanticDiagnostics,
      report(target, message, options) {
        const id = rule.definition.id;
        const issue = toIssue(id, sf, lines, target, message, options?.effortMinutes);

        if (!suppressions.isSuppressed(id, issue.range.startLine)) {
          issues.push(issue);
        }
      },
    });
    const source = sf;
    const failures = new RuleRunner(RULES).run(request.rules, context, (visit) => visitAll(source, visit));

    return {
      issues,
      measures,
      functions: functions.map((f) => f.metrics),
      halstead: halstead(sf, leaves),
      codeLines: [...code].sort((a, b) => a - b),
      executableLines: executableLines(sf, leaves, lines),
      cpdTokens: cpdTokens(sf, leaves, lines),
      diagnostics: [...syntaxWarnings(sf, lines), ...failures],
    };
  };

  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "typescript",
    name: "TypeScript / JavaScript",
    version: VERSION,
    description: "Analyses TypeScript and JavaScript with the TypeScript compiler API (syntax and type information).",
    languages: [
      { id: "typescript", name: "TypeScript", extensions: [".ts", ".tsx", ".mts", ".cts"] },
      { id: "javascript", name: "JavaScript", extensions: [".js", ".jsx", ".mjs", ".cjs"] },
    ],
    rules: RULES.map((r) => r.definition),
    prepare,
    analyzeFile,
    dispose() {
      state.program = undefined;
      state.checker = undefined;
      state.project = new ProjectFacts([], undefined);
    },
  });
}

export default createPlugin;
