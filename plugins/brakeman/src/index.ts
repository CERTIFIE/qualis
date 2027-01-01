import { readFileSync } from "node:fs";
import path from "node:path";
import {
  definePlugin,
  LineIndex,
  PLUGIN_API_VERSION,
  type AnalyzeFileRequest,
  type PluginFile,
  type PluginIssue,
  type PrepareContext,
  type RulePackAnalysis,
  type RulePackPlugin,
  type TextRange,
} from "@qualis/plugin-api";
import { runBrakeman, type Report, type Settings, type Warning } from "./brakeman.js";
import { OPTIONAL_RULES, RULE_OF, RULES } from "./rules.js";

const VERSION: string = (
  JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string }
).version;

const DEFAULT_TIMEOUT_MINUTES = 15;
const APPLICATION = "config/application.rb";
/** The files that say the versions of Ruby and of the gems; no plugin analyses them. */
const VERSIONS = /^(?:Gemfile(?:\.lock)?|gems\.(?:rb|locked)|\.ruby-version)$/;

/** The folders of the applications, relative to the project; the dummy one in the tests of a gem is left out. */
const applicationsOf = (files: readonly PluginFile[]): string[] =>
  files
    .filter(({ path: file }) => file === APPLICATION || file.endsWith(`/${APPLICATION}`))
    .map(({ path: file }) => file.slice(0, -APPLICATION.length))
    .filter((folder) => !/(?:^|\/)(?:test|spec)\//.test(folder));

function settingsOf({ options, rules }: PrepareContext): Settings {
  const { confidence, timeoutMinutes } = options;

  return {
    confidence: confidence === "high" || confidence === "weak" ? confidence : "medium",
    optionalChecks: rules.some((rule) => OPTIONAL_RULES.has(rule.id)),
    timeoutMinutes: typeof timeoutMinutes === "number" && timeoutMinutes > 0 ? timeoutMinutes : DEFAULT_TIMEOUT_MINUTES,
  };
}

/** The text of a line, without the blanks around it: Brakeman gives no columns. */
function rangeOf(line: number | null, lines: LineIndex): TextRange {
  const startLine = Math.min(Math.max(line ?? 1, 1), Math.max(lines.lineCount, 1));
  const text = lines.lineText(startLine);
  const startColumn = text.length - text.trimStart().length + 1;

  return { startLine, startColumn, endLine: startLine, endColumn: Math.max(text.trimEnd().length, startColumn) + 1 };
}

/** What Brakeman found in the applications of a project, by the file of the project it is reported on. */
class Findings {
  private readonly byFile = new Map<string, Warning[]>();
  private readonly analysed: ReadonlySet<string>;

  constructor(
    files: readonly PluginFile[],
    private readonly log: PrepareContext["log"],
  ) {
    this.analysed = new Set(files.map((file) => file.path));
  }

  of(file: string): readonly Warning[] {
    return this.byFile.get(file) ?? [];
  }

  /** Takes the warnings on an application; its folder is relative to the project. */
  add(folder: string, { warnings, errors }: Report): void {
    const elsewhere = new Set<string>();
    const unknown = new Set<string>();

    for (const warning of warnings) {
      const file = VERSIONS.test(warning.file) ? folder + APPLICATION : path.posix.join(folder, warning.file);

      if (!this.analysed.has(file)) {
        elsewhere.add(file);
      } else if (RULE_OF.has(warning.check_name)) {
        const line = VERSIONS.test(warning.file) ? 1 : warning.line;

        this.byFile.set(file, [...this.of(file), { ...warning, line }]);
      } else {
        unknown.add(warning.check_name);
      }
    }

    this.report("Brakeman has warnings on files that are not analysed", elsewhere);
    this.report("Brakeman has warnings of checks without a rule", unknown);
    this.report("Brakeman could not read a part of the application", new Set(errors.map(({ error }) => error)));
  }

  private report(what: string, which: ReadonlySet<string>): void {
    if (which.size > 0) {
      const [first = ""] = which;
      const others = which.size > 1 ? ` and ${which.size - 1} more` : "";

      this.log.log("warning", `${what}: ${first}${others}`);
    }
  }
}

export default function createPlugin(): RulePackPlugin {
  let findings: Findings | undefined;

  const prepare = async (context: PrepareContext): Promise<void> => {
    const { baseDir, files, log } = context;
    const applications = applicationsOf(files);

    if (applications.length === 0) {
      throw new Error(`no Ruby on Rails application was found (${APPLICATION})`);
    }

    findings = new Findings(files, log);

    for (const folder of applications) {
      findings.add(folder, await runBrakeman(path.join(baseDir, folder), settingsOf(context)));
    }
  };

  const analyzeFile = ({ file, content, rules }: AnalyzeFileRequest): RulePackAnalysis => {
    const lines = new LineIndex(content);
    const enabled = new Set(rules.map((rule) => rule.id));
    const issues: PluginIssue[] = [];

    for (const { check_name: check, message, confidence, line } of findings?.of(file.path) ?? []) {
      const ruleId = RULE_OF.get(check);

      if (ruleId !== undefined && enabled.has(ruleId)) {
        const text = `${message} (confidence: ${confidence.toLowerCase()})`;

        issues.push({ ruleId, message: text, range: rangeOf(line, lines) });
      }
    }

    return { issues };
  };

  return definePlugin({
    apiVersion: PLUGIN_API_VERSION,
    kind: "rule-pack",
    id: "brakeman",
    name: "Brakeman",
    version: VERSION,
    description:
      "Runs the Brakeman installed on the machine, which follows the data of a request through a Ruby on Rails application.",
    homepage: "https://brakemanscanner.org",
    languages: [
      { id: "ruby", name: "Ruby", extensions: [".rb", ".rake", ".gemspec", ".ru"] },
      { id: "erb", name: "ERB", extensions: [".erb"] },
    ],
    rules: [...RULES],
    prepare,
    analyzeFile,
    dispose() {
      findings = undefined;
    },
  });
}
