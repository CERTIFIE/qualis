import { readFileSync } from "node:fs";
import type { Linter } from "eslint";
import {
  definePlugin,
  PLUGIN_API_VERSION,
  type AnalyzeFileRequest,
  type PluginIssue,
  type RulePackAnalysis,
  type RulePackPlugin,
  type TextRange,
} from "@qualis/plugin-api";
import { ProjectLinter } from "./linter.js";
import { BY_ESLINT_NAME, RULES } from "./rules.js";

export { RULES };

const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

/** The range of a message; one character when ESLint gives no end, or an empty range. */
function rangeOf({ line, column, endLine = line, endColumn = column + 1 }: Linter.LintMessage): TextRange {
  const isEmpty = endLine < line || (endLine === line && endColumn <= column);

  return isEmpty
    ? { startLine: line, startColumn: column, endLine: line, endColumn: column + 1 }
    : { startLine: line, startColumn: column, endLine, endColumn };
}

function createPlugin(): RulePackPlugin {
  const linter = new ProjectLinter();

  const analyzeFile = async (request: AnalyzeFileRequest): Promise<RulePackAnalysis> => {
    const wanted = new Set(request.rules.map((r) => r.id));
    const { messages, diagnostics } = await linter.lint(request);
    const issues: PluginIssue[] = [];

    for (const message of messages) {
      const rule = message.ruleId ? BY_ESLINT_NAME.get(message.ruleId) : undefined;

      if (message.fatal || !message.ruleId) {
        diagnostics.push({ level: "warning", message: `ESLint: ${message.message} (line ${message.line})` });
      } else if (rule && wanted.has(rule.definition.id)) {
        issues.push({ ruleId: rule.definition.id, message: message.message, range: rangeOf(message) });
      }
    }

    return { issues, diagnostics };
  };

  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    kind: "rule-pack",
    id: "eslint",
    name: "ESLint",
    version: VERSION,
    description:
      "Runs the recommended rules of ESLint and typescript-eslint, with others about mistakes, readability and the hooks of React (strict rules available, disabled by default).",
    homepage: "https://eslint.org",
    languages: [
      { id: "typescript", name: "TypeScript", extensions: [".ts", ".tsx", ".mts", ".cts"] },
      { id: "javascript", name: "JavaScript", extensions: [".js", ".jsx", ".mjs", ".cjs"] },
    ],
    rules: RULES.map((r) => r.definition),
    prepare: (ctx) => linter.prepare(ctx),
    analyzeFile,
    dispose: () => linter.dispose(),
  });
}

export default createPlugin;
