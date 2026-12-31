import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ExternalReportInput } from "../src/external/external-report-input.js";
import { ExternalReports } from "../src/external/external-reports.js";

let root: string;

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-sarif-"));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

/** What Qualis reads from a SARIF report with one run. */
const read = (run: object, options: Omit<ExternalReportInput, "file"> = {}) => {
  const file = path.join(root, "report.sarif");

  writeFileSync(file, JSON.stringify({ version: "2.1.0", runs: [run] }));

  return ExternalReports.read([{ file, ...options }], root);
};

const at = (uri: string, more: object = {}) => ({
  locations: [{ physicalLocation: { artifactLocation: { uri }, ...more } }],
});
const result = (more: object = {}) => ({ ruleId: "R1", message: { text: "Wrong." }, ...at("src/a.ts"), ...more });
const tool = (more: object = {}) => ({ driver: { name: "Acme Scan", ...more } });

describe("the results of a SARIF report", () => {
  it.each([
    ["a pass", { kind: "pass" }],
    ["one that is gone from the baseline", { baselineState: "absent" }],
    ["an accepted suppression", { suppressions: [{ status: "accepted" }] }],
    ["a suppression without a status", { suppressions: [{}] }],
    ["one without a file", { locations: [] }],
    ["one without a rule", { ruleId: undefined }],
  ])("leave out %s", async (_, more) => {
    const { findings, outside } = await read({ tool: tool(), results: [result(more)] });

    expect(findings).toEqual([]);
    expect(outside).toBe(0);
  });

  it.each([
    ["to review", { kind: "review" }],
    ["with a rejected suppression", { suppressions: [{ status: "rejected" }] }],
  ])("keep the ones %s", async (_, more) => {
    expect((await read({ tool: tool(), results: [result(more)] })).findings).toHaveLength(1);
  });

  it("count the ones outside the project, and the ones of another project", async () => {
    const results = [result(at("../other/a.ts")), result(at("src/b.ts")), result()];
    const imported = await read({ tool: tool(), results }, { accept: (file) => file === "src/a.ts" });

    expect(imported.outside).toBe(1);
    expect(imported.otherProject).toBe(1);
    expect(imported.findings.map((finding) => finding.path)).toEqual(["src/a.ts"]);
  });

  it("of a tool that is not a compiler are left out of a build log", async () => {
    const compilerOnly = { compilerOnly: true };
    const compiler = { driver: { name: "Compilatore Microsoft (R) Visual C#" } };

    expect((await read({ tool: tool(), results: [result()] }, compilerOnly)).findings).toEqual([]);
    expect((await read({ tool: compiler, results: [result()] }, compilerOnly)).findings).toHaveLength(1);
  });

  it("find their file through the artifacts and the bases of the run", async () => {
    const { findings } = await read({
      tool: tool(),
      originalUriBaseIds: { SRC: { uri: `file://${root}/src` }, ROOT: { uri: `file://${root}/` }, NONE: {} },
      artifacts: [{ location: { uri: "from-artifact.ts" } }],
      results: [
        { ruleId: "R1", locations: [{ physicalLocation: { artifactLocation: { index: 0 } } }] },
        { ruleId: "R1", locations: [{ physicalLocation: { artifactLocation: { uri: "a.ts", uriBaseId: "SRC" } } }] },
        { ruleId: "R1", locations: [{ physicalLocation: { artifactLocation: { uri: "b.ts", uriBaseId: "ROOT" } } }] },
        { ruleId: "R1", locations: [{ physicalLocation: { artifactLocation: { uri: "c.ts", uriBaseId: "NONE" } } }] },
      ],
    });

    expect(findings.map((finding) => finding.path)).toEqual(["from-artifact.ts", "src/a.ts", "b.ts", "c.ts"]);
  });

  it("find their file through a base relative to the project", async () => {
    const at = (uri: string, uriBaseId: string) => ({
      ruleId: "R1",
      locations: [{ physicalLocation: { artifactLocation: { uri, uriBaseId } } }],
    });
    const { findings } = await read({
      tool: tool(),
      originalUriBaseIds: { SRC: { uri: "src" }, BROKEN: { uri: "https://[" } },
      results: [at("a.ts", "SRC"), at("b.ts", "BROKEN"), at("src/c.ts", "OTHER")],
    });

    expect(findings.map((finding) => finding.path)).toContain("src/a.ts");
    expect(findings.map((finding) => finding.path)).toContain("src/c.ts");
  });
});

describe("the rules of a SARIF report", () => {
  it("are found by index, in the tool or in one of its extensions, and by id", async () => {
    const { findings, rules } = await read({
      tool: {
        driver: { name: "Acme Scan", rules: [{ id: "D0", name: "driver-rule" }, {}] },
        extensions: [
          { rules: [{ id: "E0", shortDescription: { text: "Extension rule" }, helpUri: "https://example.com/e0" }] },
        ],
      },
      results: [
        result({ ruleId: undefined, ruleIndex: 0 }),
        result({ ruleId: undefined, rule: { index: 0, toolComponent: { index: 0 } } }),
        result({ ruleId: undefined, rule: { index: 0, toolComponent: { index: 1 } } }),
        result({ ruleId: undefined, rule: { id: "E0" } }),
        result({ ruleId: "unknown", ruleIndex: 9 }),
      ],
    });

    expect(findings.map((finding) => finding.id)).toEqual(
      ["D0", "D0", "E0", "E0", "unknown"].map((id) => `external:acme-scan:${id}`),
    );

    expect(rules.get("external:acme-scan:D0")?.name).toBe("driver-rule");

    expect(rules.get("external:acme-scan:E0")).toMatchObject({
      name: "Extension rule",
      description: "Extension rule",
      helpUri: "https://example.com/e0",
      security: false,
    });

    expect(rules.get("external:acme-scan:unknown")).toMatchObject({ name: "unknown", security: false });
  });

  it("are about security by their tags or their score, and give the level a result does not", async () => {
    const { findings, rules } = await read({
      tool: tool({
        rules: [
          { id: "tag", properties: { tags: ["Security"] }, defaultConfiguration: { level: "error" } },
          { id: "score", properties: { "security-severity": "7.5" }, help: { uri: "https://example.com/score" } },
          { id: "style", properties: { tags: ["style", 1] }, fullDescription: { text: "In full" } },
        ],
      }),
      results: ["tag", "score", "style"].map((ruleId) => result({ ruleId })),
    });
    const ruleOf = (id: string) => rules.get(`external:acme-scan:${id}`);

    expect(findings.map((finding) => finding.level)).toEqual(["error", "warning", "warning"]);
    expect(["tag", "score", "style"].map((id) => ruleOf(id)?.security)).toEqual([true, true, false]);
    expect(ruleOf("score")?.helpUri).toBe("https://example.com/score");
    expect(ruleOf("style")?.description).toBe("In full");
  });

  it("give the text of a message, with its arguments", async () => {
    const { findings } = await read({
      tool: tool({ rules: [{ id: "R1", name: "the-rule", messageStrings: { long: { text: "{0} of {1}, {2}" } } }] }),
      results: [
        result({ message: { id: "long", arguments: ["one", 2] } }),
        result({ message: { id: "missing" } }),
        result({ message: {} }),
      ],
    });

    expect(findings.map((finding) => finding.message)).toEqual(["one of 2, {2}", "the-rule", "the-rule"]);
  });

  it("belong to a tool called SARIF when the report does not name it", async () => {
    expect((await read({ results: [result()] })).findings[0]?.id).toBe("external:sarif:R1");
  });
});
