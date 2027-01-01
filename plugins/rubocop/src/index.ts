import { readFileSync } from "node:fs";
import path from "node:path";
import {
  definePlugin,
  LineIndex,
  PLUGIN_API_VERSION,
  type AnalyzeFileRequest,
  type PluginIssue,
  type PrepareContext,
  type RulePackAnalysis,
  type RulePackPlugin,
  type TextRange,
} from "@qualis/plugin-api";
import { RuboCop, type Offense } from "./rubocop.js";
import { RubyProject } from "./ruby-project.js";
import { COP_OF, RULE_OF, RULES } from "./rules.js";

const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const DEFAULT_TIMEOUT_MINUTES = 10;

/** RuboCop counts characters, and its last column is the last one it marks; Qualis counts UTF-16 units and ends after it. */
function rangeOf({ location }: Offense, lines: LineIndex): TextRange {
  const startLine = Math.min(Math.max(location.start_line, 1), Math.max(lines.lineCount, 1));
  const endLine = Math.min(Math.max(location.last_line, startLine), Math.max(lines.lineCount, 1));
  const units = (line: number, characters: number) =>
    Array.from(lines.lineText(line)).slice(0, characters).join("").length;
  const startColumn = units(startLine, location.start_column - 1) + 1;
  const endColumn = units(endLine, location.last_column) + 1;
  const isEmpty = endLine === startLine && endColumn <= startColumn;

  return { startLine, startColumn, endLine, endColumn: isEmpty ? startColumn + 1 : endColumn };
}

/** The message of an offense, with the paths it names relative to the project. */
const messageOf = ({ message }: Offense, baseDir: string): string => message.replaceAll(baseDir + path.sep, "");

export default function createPlugin(): RulePackPlugin {
  const offenses = new Map<string, Offense[]>();

  const prepare = async ({ baseDir, files, options, rules, log }: PrepareContext): Promise<void> => {
    const project = new RubyProject(baseDir, files);
    const cops = rules
      .map((rule) => COP_OF.get(rule.id))
      .filter((cop) => cop !== undefined)
      .filter((cop) => cop.gem !== "rubocop-rails" || project.usesRails);

    if (cops.length === 0) {
      return;
    }

    const minutes = options["timeoutMinutes"];
    const timeout = typeof minutes === "number" && minutes > 0 ? minutes : DEFAULT_TIMEOUT_MINUTES;

    const found = await new RuboCop(project, log, timeout).run(
      files.map((file) => file.absolutePath),
      cops,
    );

    for (const { path: file, absolutePath } of files) {
      offenses.set(
        absolutePath,
        (found.get(absolutePath) ?? [])
          // A cop for Rails looks at the applications only: the other files of the project are not for it.
          .filter((offense) => !offense.cop_name.startsWith("Rails/") || project.isOfRails(file))
          .map((offense) => ({ ...offense, message: messageOf(offense, baseDir) })),
      );
    }
  };

  const analyzeFile = ({ file, content }: AnalyzeFileRequest): RulePackAnalysis => {
    const lines = new LineIndex(content);
    const issues: PluginIssue[] = [];

    for (const offense of offenses.get(file.absolutePath) ?? []) {
      const ruleId = RULE_OF.get(offense.cop_name);

      // `Lint/Syntax` has no rule: the Ruby plugin says which files have syntax errors.
      if (ruleId !== undefined) {
        issues.push({ ruleId, message: offense.message, range: rangeOf(offense, lines) });
      }
    }

    return { issues };
  };

  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    kind: "rule-pack",
    id: "rubocop",
    name: "RuboCop",
    version: VERSION,
    description:
      "Runs the RuboCop installed on the machine, with its cops on errors, security, Ruby on Rails and performance.",
    homepage: "https://rubocop.org",
    languages: [{ id: "ruby", name: "Ruby", extensions: [".rb", ".rake", ".gemspec", ".ru"] }],
    rules: [...RULES],
    prepare,
    analyzeFile,
    dispose: () => offenses.clear(),
  });
}
