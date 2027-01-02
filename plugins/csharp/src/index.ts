import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Language, Parser, type Node, type Tree } from "web-tree-sitter";
import {
  definePlugin,
  LineIndex,
  PLUGIN_API_VERSION,
  RuleRunner,
  Suppressions,
  type AnalyzeFileRequest,
  type FileAnalysis,
  type LanguagePlugin,
  type PluginDiagnostic,
  type PluginIssue,
} from "@qualis/plugin-api";
import { factsOf, projectFacts, type ProjectFacts } from "./project.js";
import { executableLines } from "./executable-lines.js";
import { analyzeRazor, MARKUP, RAZOR } from "./razor.js";
import type { Rule, RuleContext } from "./rule.js";
import { RULES } from "./rules.js";
import { collectConstants } from "./rules/constants.js";
import { analyzeStructure } from "./structure.js";
import { rangeOf, walk } from "./syntax.js";
import { codeAndCommentLines, collectTokens, cpdTokens, halstead } from "./tokens.js";

const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const require = createRequire(import.meta.url);

let languagePromise: Promise<Language> | undefined;

/** The grammar shipped in grammar/ (published package), or the one of the dev dependency. */
function grammarPath(): string {
  const bundled = fileURLToPath(new URL("../grammar/tree-sitter-c_sharp.wasm", import.meta.url));

  return existsSync(bundled) ? bundled : require.resolve("tree-sitter-c-sharp/tree-sitter-c_sharp.wasm");
}

/** Loads the tree-sitter runtime and the C# grammar (WebAssembly) once per process. */
function loadLanguage(): Promise<Language> {
  languagePromise ??= (async () => {
    await Parser.init();

    return Language.load(grammarPath());
  })();

  return languagePromise;
}

/** The warning about the syntax errors of a file, which names the line of the first. */
function syntaxErrors(root: Node): PluginDiagnostic[] {
  if (!root.hasError) {
    return [];
  }

  let first: number | undefined;

  walk(root, (n) => {
    if (first === undefined && (n.type === "ERROR" || n.isMissing)) {
      first = n.startPosition.row + 1;
    }

    return first === undefined && n.hasError;
  });

  return [
    {
      level: "warning",
      message: `Syntax error near line ${first ?? "?"}; results for this file may be incomplete.`,
    },
  ];
}

type Reported = { issues: PluginIssue[]; diagnostics: PluginDiagnostic[] };

/** Runs the enabled rules on a file. */
function runRules(
  root: Node,
  enabled: AnalyzeFileRequest["rules"],
  shared: Omit<RuleContext, "params" | "constants" | "root" | "report">,
): Reported {
  const suppressions = Suppressions.parse(shared.comments);
  const issues: PluginIssue[] = [];
  const constants = collectConstants(root);
  const context = (rule: Rule, params: RuleContext["params"]): RuleContext => ({
    ...shared,
    root,
    params,
    constants,
    report(target, message, options) {
      const id = rule.definition.id;
      const range = "startLine" in target ? target : rangeOf(target);

      if (!suppressions.isSuppressed(id, range.startLine)) {
        issues.push({
          ruleId: id,
          message,
          range,
          ...(options?.effortMinutes !== undefined && { effortMinutes: options.effortMinutes }),
        });
      }
    },
  });

  // Comments are not code: the rules do not visit them. Rule checks may re-parse snippets with the shared parser,
  // so they run after the visit (RuleRunner runs every check last).
  const diagnostics = new RuleRunner(RULES).run(enabled, context, (visit) =>
    walk(root, (node) => {
      if (node.type === "comment") {
        return false;
      }

      visit(node);

      return true;
    }),
  );

  return { issues, diagnostics };
}

function analyzeTree(tree: Tree, parser: Parser, project: ProjectFacts, request: AnalyzeFileRequest): FileAnalysis {
  const lines = new LineIndex(request.content);
  const tokens = collectTokens(tree);
  const { code, comment } = codeAndCommentLines(tokens, lines);
  const structure = analyzeStructure(tree, tokens.leaves, code);
  const measures = {
    lines: lines.lineCount,
    ncloc: code.size,
    commentLines: comment.size,
    functions: structure.functions.length,
    classes: structure.classes,
    statements: structure.statements,
    complexity: structure.complexity,
    cognitiveComplexity: structure.cognitiveComplexity,
  };
  const { issues, diagnostics } = runRules(tree.rootNode, request.rules, {
    project,
    lines,
    comments: tokens.comments,
    functions: structure.functions,
    measures,
    parser,
  });

  return {
    issues,
    measures,
    functions: structure.functions.map((f) => f.metrics),
    halstead: halstead(tokens.leaves),
    codeLines: [...code].sort((a, b) => a - b),
    executableLines: executableLines(tree),
    cpdTokens: cpdTokens(tokens.leaves),
    diagnostics: [...syntaxErrors(tree.rootNode), ...diagnostics],
  };
}

async function createPlugin(): Promise<LanguagePlugin> {
  const language = await loadLanguage();
  const parser = new Parser();

  parser.setLanguage(language);

  let project: ProjectFacts | undefined;

  const analyzeFile = (request: AnalyzeFileRequest): FileAnalysis => {
    if (request.file.language === RAZOR) {
      return analyzeRazor(request);
    }

    const tree = parser.parse(request.content);

    if (!tree) {
      throw new Error("tree-sitter could not parse the file");
    }

    try {
      return analyzeTree(tree, parser, project ?? factsOf([request.content], parser), request);
    } finally {
      tree.delete();
    }
  };

  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "csharp",
    name: "C#",
    version: VERSION,
    description:
      "Analyses C# with the tree-sitter C# grammar (syntax only, no semantic model), and the markup of Razor pages.",
    languages: [
      { id: "csharp", name: "C#", extensions: [".cs"] },
      { id: RAZOR, name: "Razor", extensions: [".cshtml", ".razor"] },
    ],
    rules: [...RULES, ...MARKUP].map((r) => r.definition),
    prepare({ files }) {
      project = projectFacts(
        files.filter((file) => file.language !== RAZOR),
        parser,
      );
    },
    analyzeFile,
    dispose() {
      parser.delete();
    },
  });
}

export default createPlugin;
