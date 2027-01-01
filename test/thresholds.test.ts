import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { ConfigDefaults, ConfigResolver } from "../packages/core/src/index.js";
import { RULES as CSHARP_RULES } from "../plugins/csharp/src/rules.js";
import { RULES as RUBY_RULES } from "../plugins/ruby/src/rules.js";
import { RULES as TYPESCRIPT_RULES } from "../plugins/typescript/src/index.js";

const DEFAULT_QUALITY_GATE = ConfigDefaults.QUALITY_GATE;

const loadConfig = ConfigResolver.load.bind(ConfigResolver);

const ALL_RULES = [...TYPESCRIPT_RULES, ...CSHARP_RULES, ...RUBY_RULES];
const PLUGINS = ["typescript", "csharp", "ruby"];

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The rows of the "Thresholds" table of the configuration page: threshold → default. */
function documentedDefaults(): Map<string, string> {
  const page = readFileSync(path.join(root, "docs/content/configuration.md"), "utf8");
  const section = page.slice(page.indexOf("## Thresholds"), page.indexOf("## Output"));
  const rows = section.split("\n").filter((line) => line.startsWith("| ") && !line.startsWith("| Threshold"));

  return new Map(
    rows.map((row) => row.split("|").map((cell) => cell.trim())).map((cells) => [cells[1] ?? "", cells[2] ?? ""]),
  );
}

/** The default of a rule parameter, the same in every language; a mismatch fails the test. */
function paramDefault(rule: string, param: string): string {
  const values = ALL_RULES.map((r) => r.definition)
    .filter((d) => PLUGINS.some((plugin) => d.id === `${plugin}:${rule}`))
    .map((d) => d.params?.find((p) => p.name === param)?.default);

  expect(values).toHaveLength(PLUGINS.length);
  expect(new Set(values).size).toBe(1);

  return String(values[0]);
}

/** How the table words a condition of the gate. */
function wording(c: (typeof DEFAULT_QUALITY_GATE.conditions)[number]): string {
  const words: Record<string, string> = {
    issues: `${String(c.threshold)} new issues`,
    securityHotspots: `${String(c.threshold)} new security hotspots`,
    coverage: `coverage ≥ ${String(c.threshold)} %`,
    duplicatedLinesDensity: `duplicated lines ≤ ${String(c.threshold)} %`,
    securityRating: `security rating ${String(c.threshold)} or better`,
    testFailures: `${String(c.threshold)} failed tests`,
    failedFiles: `${String(c.threshold)} files not analysed`,
  };

  return words[c.metric] ?? `unknown condition ${c.metric}`;
}

describe("the thresholds of the documentation", () => {
  it("are the defaults of the code", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "qualis-thresholds-"));
    const config = loadConfig(dir);

    rmSync(dir, { recursive: true, force: true });

    const gate = (scope: string) =>
      DEFAULT_QUALITY_GATE.conditions
        .filter((c) => c.scope === scope)
        .map(wording)
        .join(", ");

    expect(Object.fromEntries(documentedDefaults())).toEqual({
      "Cognitive complexity of a function": paramDefault("cognitive-complexity", "max"),
      "Cyclomatic complexity of a function (rule off by default)": paramDefault("function-complexity", "max"),
      "Parameters of a function": paramDefault("too-many-parameters", "max"),
      "Lines of code of a file": paramDefault("file-too-long", "max"),
      "Duplicated block": `${config.duplication.minTokens} tokens, ${config.duplication.minLines} lines`,
      "Maintainability rating: debt ratio limits of A, B, C, D": `${config.ratings.maintainabilityThresholds.join(", ")} %`,
      "Development cost of a line, for the debt ratio": `${config.ratings.developmentCostMinutesPerLine} min`,
      "Quality gate on new code": gate("new"),
      "Quality gate on the whole project": gate("overall"),
    });
  });

  it("match the rules that are on and off by default", () => {
    const enabled = (rule: string) =>
      PLUGINS.map(
        (plugin) => ALL_RULES.find((r) => r.definition.id === `${plugin}:${rule}`)?.definition.enabledByDefault,
      );

    expect(enabled("cognitive-complexity")).toEqual([true, true, true]);
    expect(enabled("function-complexity")).toEqual([false, false, false]);
  });
});
