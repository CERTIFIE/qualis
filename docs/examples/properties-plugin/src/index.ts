import {
  definePlugin,
  LineIndex,
  PLUGIN_API_VERSION,
  Suppressions,
  type AnalyzeFileRequest,
  type FileAnalysis,
  type PluginIssue,
  type Reference,
  type RuleDefinition,
} from "@qualis/plugin-api";

// A language plugin for Java .properties files, as java.util.Properties.load reads them: comments start with # or !,
// a line ending with an odd number of backslashes continues on the next one, and the key ends at the first
// unescaped =, : or white space.

const PROPERTIES_LOAD: Reference = {
  publisher: "Oracle",
  title: "Java SE 21 API: java.util.Properties.load(Reader)",
  url: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Properties.html#load(java.io.Reader)",
};

const RULES: RuleDefinition[] = [
  {
    id: "properties:duplicate-key",
    name: "Keys should not be defined twice",
    languages: ["properties"],
    type: "bug",
    severity: "major",
    tags: ["pitfall"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports a key that an earlier line of the file already defines.",
    rationale:
      "Properties.load puts every entry in the table as it reads it, so a second definition silently replaces the first: the value someone reads at the top of the file is not the one the program gets.",
    references: [PROPERTIES_LOAD],
    noncompliantExample: "timeout=30\nretries=3\ntimeout=60",
    compliantExample: "timeout=60\nretries=3",
  },
  {
    id: "properties:trailing-whitespace",
    name: "Values should not end with white space",
    languages: ["properties"],
    type: "code-smell",
    severity: "minor",
    tags: ["pitfall"],
    enabledByDefault: true,
    effortMinutes: 1,
    description: "Reports a value that ends with spaces or tabs.",
    rationale:
      "Properties.load skips the white space before a value but keeps every character after it, so trailing spaces become part of the value: a host name or a path that looks right does not match.",
    references: [PROPERTIES_LOAD],
    noncompliantExample: "host=example.com  ",
    compliantExample: "host=example.com",
  },
];

/** A key and value of the file, with where they are. */
interface Entry {
  key: string;
  value: string;
  /** 1-based lines of the entry: a continued value spans several. */
  firstLine: number;
  lastLine: number;
  /** 1-based column where the key starts, on the first line. */
  keyColumn: number;
}

/** Whether a line ends with an odd number of backslashes, which continues it on the next line. */
function continues(line: string): boolean {
  let backslashes = 0;

  while (line[line.length - 1 - backslashes] === "\\") {
    backslashes++;
  }

  return backslashes % 2 === 1;
}

/** The index where the key of a logical line ends: the first unescaped `=`, `:` or white space. */
function keyEnd(text: string): number {
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "\\") {
      i++;
    } else if (text[i] === "=" || text[i] === ":" || text[i] === " " || text[i] === "\t") {
      return i;
    }
  }

  return text.length;
}

/** The entries and the comments of a file. */
function parse(lines: string[]) {
  const entries: Entry[] = [];
  const comments: Array<{ startLine: number; endLine: number; text: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const text = line.trimStart();

    if (text === "") {
      continue;
    }

    if (text.startsWith("#") || text.startsWith("!")) {
      comments.push({ startLine: i + 1, endLine: i + 1, text });
      continue;
    }

    const first = i;
    let logical = text;

    while (continues(logical) && i + 1 < lines.length) {
      i++;
      logical = logical.slice(0, -1) + (lines[i] ?? "").trimStart();
    }

    const end = keyEnd(logical);
    const value = logical.slice(end).replace(/^[ \t]*[=:]?[ \t]*/, "");

    entries.push({
      key: logical.slice(0, end),
      value,
      firstLine: first + 1,
      lastLine: i + 1,
      keyColumn: line.length - text.length + 1,
    });
  }

  return { entries, comments };
}

/** The issues of the enabled rules, without the suppressed ones. */
function issues(entries: Entry[], enabled: Set<string>, suppressions: Suppressions, lines: string[]): PluginIssue[] {
  const found: PluginIssue[] = [];
  const seen = new Map<string, Entry>();

  for (const entry of entries) {
    const earlier = seen.get(entry.key);
    const keyRange = {
      startLine: entry.firstLine,
      startColumn: entry.keyColumn,
      endLine: entry.firstLine,
      endColumn: entry.keyColumn + entry.key.length,
    };

    if (earlier && enabled.has("properties:duplicate-key")) {
      found.push({
        ruleId: "properties:duplicate-key",
        message: `"${entry.key}" is already defined on line ${earlier.firstLine}; this value replaces it.`,
        range: keyRange,
      });
    }

    seen.set(entry.key, entry);

    const last = lines[entry.lastLine - 1] ?? "";

    if (/[ \t]$/.test(entry.value) && enabled.has("properties:trailing-whitespace")) {
      const trimmed = last.trimEnd().length;

      found.push({
        ruleId: "properties:trailing-whitespace",
        message: `The value of "${entry.key}" ends with white space, which becomes part of it.`,
        range: {
          startLine: entry.lastLine,
          startColumn: trimmed + 1,
          endLine: entry.lastLine,
          endColumn: last.length + 1,
        },
      });
    }
  }

  return found.filter((issue) => !suppressions.isSuppressed(issue.ruleId, issue.range.startLine));
}

/** Analyses one file: issues of the enabled rules and the measures of the file. */
export function analyzeProperties({ content, rules }: AnalyzeFileRequest): FileAnalysis {
  const index = new LineIndex(content);
  const lines = content.split(/\r\n|\r|\n/);
  const { entries, comments } = parse(lines);
  const codeLines = entries.flatMap((e) =>
    Array.from({ length: e.lastLine - e.firstLine + 1 }, (_, k) => e.firstLine + k),
  );
  // A comment line counts when it says something: a letter or a digit, not a ruler such as "# ----".
  const commentLines = comments.filter((c) => /[\p{L}\p{N}]/u.test(c.text)).length;
  const enabled = new Set(rules.map((r) => r.id));

  return {
    issues: issues(entries, enabled, Suppressions.parse(comments), lines),
    measures: {
      lines: index.lineCount,
      ncloc: codeLines.length,
      commentLines,
      functions: 0,
      classes: 0,
      statements: entries.length,
      complexity: 0,
      cognitiveComplexity: 0,
    },
    codeLines,
    // Nothing in a configuration file is executed: no line is to cover, and the file does not lower the coverage.
    executableLines: [],
  };
}

export default definePlugin({
  apiVersion: PLUGIN_API_VERSION,
  id: "properties",
  name: "Java properties",
  version: "1.0.0",
  description: "Duplicate keys and trailing white space in Java .properties files.",
  languages: [{ id: "properties", name: "Java properties", extensions: [".properties"] }],
  rules: RULES,
  analyzeFile: analyzeProperties,
});
