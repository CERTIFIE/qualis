import { readFileSync } from "node:fs";
import { Parser, type Tree } from "web-tree-sitter";
import {
  definePlugin,
  LineIndex,
  Markup,
  PLUGIN_API_VERSION,
  type AnalyzeFileRequest,
  type FileAnalysis,
  type LanguagePlugin,
  type PrepareContext,
} from "@qualis/plugin-api";
import { cognitiveComplexity } from "./cognitive-complexity.js";
import { countDecisions } from "./cyclomatic-complexity.js";
import { executableLines } from "./executable-lines.js";
import { loadLanguage, syntaxErrors } from "./grammar.js";
import { ProjectFacts } from "./project.js";
import { RailsProjects } from "./rails-projects.js";
import { ERB, RUBY } from "./rule.js";
import { RAILS_RULES, RULES } from "./rules.js";
import { runRules } from "./run-rules.js";
import { analyzeStructure } from "./structure.js";
import { readTemplate, templateLines, templateMeasures } from "./template.js";
import { codeAndCommentLines, collectTokens, cpdTokens, halstead } from "./tokens.js";

const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const RAILS_IDS = new Set(RAILS_RULES.map((rule) => rule.definition.id));

const sorted = (lines: Set<number>) => [...lines].sort((a, b) => a - b);

function analyzeRuby(tree: Tree, parser: Parser, request: AnalyzeFileRequest, project: ProjectFacts): FileAnalysis {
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
  const { issues, diagnostics } = runRules(tree.rootNode, request, {
    project,
    markup: [],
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
    codeLines: sorted(code),
    executableLines: executableLines(tree),
    cpdTokens: cpdTokens(tree.rootNode, tokens.leaves),
    diagnostics: [...syntaxErrors(tree.rootNode), ...diagnostics],
  };
}

/** The error-tolerant reading of a template is its normal one: markup between two tags may split a statement. */
function analyzeTemplate(parser: Parser, request: AnalyzeFileRequest, project: ProjectFacts): FileAnalysis {
  const lines = new LineIndex(request.content);
  const template = readTemplate(request.content, lines);

  return withTree(parser, template.ruby, (tree) => {
    const comments = [...template.comments, ...collectTokens(tree).comments];
    const code = templateLines(request.content, template.comments, lines);
    const { comment } = codeAndCommentLines({ leaves: [], comments }, lines);
    const root = tree.rootNode;
    const measures = templateMeasures(
      { lines: lines.lineCount, code: code.size, comment: comment.size, tags: template.tags },
      { cyclomatic: countDecisions(root), cognitive: cognitiveComplexity(root, undefined) },
    );
    const { issues, diagnostics } = runRules(root, request, {
      project,
      markup: Markup.read(template.markup, lines),
      lines,
      comments,
      functions: [],
      measures,
      parser,
    });

    // Coverage tools for Ruby do not follow the templates: nothing in them is a line to cover.
    return { issues, measures, codeLines: sorted(code), executableLines: [], diagnostics };
  });
}

function withTree<T>(parser: Parser, code: string, use: (tree: Tree) => T): T {
  const tree = parser.parse(code);

  if (!tree) {
    throw new Error("tree-sitter could not parse the file");
  }

  try {
    return use(tree);
  } finally {
    tree.delete();
  }
}

/** The option `rails`: true or false decides for every file, without it the gems of the project do. */
function railsOption(options: PrepareContext["options"]): boolean | undefined {
  const { rails } = options;

  if (rails !== undefined && typeof rails !== "boolean") {
    throw new Error('The option "rails" must be true or false.');
  }

  return rails;
}

async function createPlugin(): Promise<LanguagePlugin> {
  const language = await loadLanguage();
  const parser = new Parser();
  let projects: RailsProjects | undefined;
  let facts: ProjectFacts | undefined;

  parser.setLanguage(language);

  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    id: "ruby",
    name: "Ruby",
    version: VERSION,
    description:
      "Analyses Ruby and the ERB templates with the tree-sitter Ruby grammar, with rules for Ruby on Rails (syntax only, no Ruby needed).",
    languages: [
      { id: RUBY, name: "Ruby", extensions: [".rb", ".rake", ".gemspec", ".ru"] },
      { id: ERB, name: "ERB", extensions: [".erb"] },
    ],
    rules: RULES.map((r) => r.definition),
    prepare({ baseDir, files, options }) {
      projects = new RailsProjects(baseDir, railsOption(options));
      facts = ProjectFacts.of(files);
    },
    analyzeFile(request) {
      const isRails = projects?.includes(request.file.path) ?? true;
      const rules = isRails ? request.rules : request.rules.filter(({ id }) => !RAILS_IDS.has(id));
      const own = { ...request, rules };
      const project = facts ?? new ProjectFacts([request.content]);

      return request.file.language === ERB
        ? analyzeTemplate(parser, own, project)
        : withTree(parser, request.content, (tree) => analyzeRuby(tree, parser, own, project));
    },
    dispose() {
      parser.delete();
    },
  });
}

export default createPlugin;
