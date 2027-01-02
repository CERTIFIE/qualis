import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { Report } from "@qualis/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Analyzer, SchemaValidator, SourceTextRules } from "../src/index.js";
import { CLI_DIR, git, write } from "./analyze-test-kit.js";

const RULE = "source-text:bidirectional-characters";
const RLO = "\u202E";
const LRI = "\u2066";
const PDI = "\u2069";
const ATTACK = `/*${RLO} } ${LRI}if (isAdmin)${PDI} ${LRI} begin admins only */`;

let root: string;

const configure = (config: object = {}) =>
  write(
    root,
    "qualis.config.json",
    JSON.stringify({
      plugins: ["@qualis/plugin-typescript"],
      newCode: { reference: null },
      dependencies: { enabled: false },
      ...config,
    }),
  );
const analyze = () => Analyzer.analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR] });
const issuesOf = (report: Report) => report.issues.filter((i) => i.ruleId === RULE);
const places = (report: Report) => issuesOf(report).map((i) => `${i.path}:${i.range.startLine}`);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-source-text-"));
  configure();
  write(root, "src/index.ts", "export const x = 1;\n");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("analyze: bidirectional control characters", () => {
  it("reports the lines that have them in files of any language, tests included", async () => {
    git(root, "init", "-q");
    write(root, "src/access.ts", `export const a = 1;\n${ATTACK}\n`);
    write(root, "test/access.test.ts", `// ${RLO}x\n`);
    write(root, "deploy.sh", `echo one\necho "${LRI}two"\n`);
    write(root, ".gitignore", "ignored.sh\n");
    write(root, "ignored.sh", `echo "${RLO}"\n`);

    const report = await analyze();
    const code = issuesOf(report).find((i) => i.path === "src/access.ts");

    expect(places(report).sort()).toEqual(["deploy.sh:2", "src/access.ts:2", "test/access.test.ts:1"]);
    expect(code).toMatchObject({ type: "security-hotspot", severity: "critical", range: { startLine: 2, endLine: 2 } });
    expect(code?.range.startColumn).toBe(ATTACK.indexOf(RLO) + 1);

    expect(code?.message).toContain(
      "U+202E (right-to-left override), U+2066 (left-to-right isolate), U+2069 (pop directional isolate)",
    );

    expect(report.files.find((f) => f.path === "src/access.ts")?.measures.issues).toBe(1);
    expect(report.measures.overall.issues.securityHotspots).toBe(3);
    expect(SchemaValidator.validate("report", report).errors).toEqual([]);
  });

  it("looks outside a git repository too", async () => {
    write(root, "run.py", `name = "${RLO}x"\n`);
    write(root, "node_modules/a/index.js", `// ${RLO}\n`);

    expect(places(await analyze())).toEqual(["run.py:1"]);
  });

  it("leaves out the marks, the binary files and the text in Arabic or Hebrew", async () => {
    write(root, "a.txt", "one\u200Etwo\u200F \u061C \u0634\u0643\u0631\u0627 \u05E9\u05DC\u05D5\u05DD\n");
    write(root, "b.bin", `\0${RLO}`);

    expect(places(await analyze())).toEqual([]);
  });

  it("follows the settings and the qualis-ignore comments", async () => {
    write(root, "locales/ar.json", `{"a": "${LRI}b${PDI}"}\n`);
    write(root, "a.yml", `a: "${LRI}b" # qualis-ignore-line ${RULE} -- shown as it is\nc: "${LRI}d"\n`);

    configure({ rules: { [RULE]: { exclude: ["locales/**"] } } });
    expect(places(await analyze())).toEqual(["a.yml:2"]);
    configure({ rules: { [RULE]: "off" } });
    expect(places(await analyze())).toEqual([]);
  });

  it("knows the new lines", async () => {
    git(root, "init", "-q", "-b", "main");
    write(root, "a.yml", `a: "${LRI}b"\n`);
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "one");
    write(root, "a.yml", `a: "${LRI}b"\nc: "${LRI}d"\n`);
    write(root, "b.yml", `a: "${LRI}b"\n`);
    configure({ newCode: { reference: "main" } });

    expect(issuesOf(await analyze()).map((i) => [i.path, i.range.startLine, i.isNew])).toEqual([
      ["a.yml", 1, false],
      ["a.yml", 2, true],
      ["b.yml", 1, true],
    ]);
  });

  it("has examples that it reports and does not report", async () => {
    const [rule] = SourceTextRules.MANIFEST.rules;

    write(root, "src/bad.ts", rule?.noncompliantExample?.replaceAll("[U+202E]", RLO) ?? "");
    write(root, "src/good.ts", rule?.compliantExample ?? "");

    expect(places(await analyze())).toEqual(["src/bad.ts:1"]);
  });
});
