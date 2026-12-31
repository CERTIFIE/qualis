import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadSchema, SCHEMA_IDS, SCHEMA_NAMES, type Report } from "@qualis/schema";
import { Analyzer, SarifExport } from "../src/index.js";
import { gitPath } from "./git-path.js";

const analyze = Analyzer.analyze.bind(Analyzer);

const toSarif = SarifExport.of.bind(SarifExport);

const addFormats = ((addFormatsModule as unknown as { default?: unknown }).default ?? addFormatsModule) as (
  ajv: Ajv2020,
) => Ajv2020;
const here = path.dirname(fileURLToPath(import.meta.url));
const CLI_DIR = path.resolve(here, "../../cli");
const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "t",
  GIT_AUTHOR_EMAIL: "t@t",
  GIT_COMMITTER_NAME: "t",
  GIT_COMMITTER_EMAIL: "t@t",
};
const git = (cwd: string, ...args: string[]) => execFileSync(gitPath(), args, { cwd, env, stdio: "pipe" });

type Json = Record<string, unknown>;

/**
 * The published schemas leave most objects open (`additionalProperties` unset), so a field the code writes but the
 * schema does not describe passes validation silently. This closes every object schema (`unevaluatedProperties:
 * false`, which also works across `allOf`), to catch such drift in reports produced by the real analysis.
 */
function strict(schema: Json, openDefs: Set<string>): Json {
  const visit = (node: unknown, inAllOf: boolean, defName?: string): unknown => {
    if (Array.isArray(node)) {
      return node.map((n) => visit(n, inAllOf));
    }

    if (!node || typeof node !== "object") {
      return node;
    }

    const out: Json = {};

    for (const [key, value] of Object.entries(node as Json)) {
      if (key === "allOf") {
        out[key] = (value as unknown[]).map((v) => visit(v, true));
      } else if (key === "if" || key === "not") {
        out[key] = value;
      } // conditions test a few properties of an object: never closed
      else if (key === "$defs") {
        out[key] = Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, visit(v, false, k)]));
      } else if (key === "properties") {
        out[key] = Object.fromEntries(Object.entries(value as Json).map(([k, v]) => [k, visit(v, false)]));
      } else {
        out[key] = visit(value, false);
      }
    }

    const closable =
      ("properties" in out || "allOf" in out) && !("additionalProperties" in out) && !("unevaluatedProperties" in out);

    if (closable && !inAllOf && !(defName && openDefs.has(defName))) {
      out["unevaluatedProperties"] = false;
    }

    return out;
  };

  return visit(schema, false) as Json;
}

/** `$defs` names referenced from an `allOf`: they must stay open, the schema that composes them is closed instead. */
function composedDefs(schemas: Json[]): Set<string> {
  const names = new Set<string>();
  const visit = (node: unknown) => {
    if (Array.isArray(node)) {
      return node.forEach(visit);
    }

    if (!node || typeof node !== "object") {
      return;
    }

    for (const [key, value] of Object.entries(node as Json)) {
      if (key === "allOf") {
        for (const item of value as Json[]) {
          if (typeof item["$ref"] === "string") {
            names.add(item["$ref"].split("/").pop()!);
          }
        }
      }

      visit(value);
    }
  };

  schemas.forEach(visit);

  return names;
}

function strictValidator() {
  const schemas = SCHEMA_NAMES.map((n) => loadSchema(n) as Json);
  const open = composedDefs(schemas);
  const ajv = new Ajv2020({ allErrors: true, strict: false });

  addFormats(ajv);

  for (const s of schemas) {
    ajv.addSchema(strict(s, open));
  }

  return (data: unknown) => {
    const fn = ajv.getSchema(SCHEMA_IDS.report)!;

    return fn(data) ? [] : (fn.errors ?? []).map((e) => `${e.instancePath} ${e.message} ${JSON.stringify(e.params)}`);
  };
}

describe("report contract (strict schema)", () => {
  let root: string;
  let report: Report;

  beforeAll(async () => {
    root = mkdtempSync(path.join(tmpdir(), "qualis-drift-"));
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
      writeFileSync(path.join(root, file), content);
    };

    git(root, "init", "-q", "-b", "main");
    write("src/a.ts", "export function a(x: number) {\n  if (x > 1) return x;\n  return 0;\n}\n");
    write("src/Svc.cs", "public class Svc\n{\n    public int Twice(int x) => x * 2;\n}\n");
    git(root, "add", ".");
    git(root, "commit", "-q", "-m", "base");
    git(root, "checkout", "-q", "-b", "feature");
    write("src/b.ts", "export function b(code: string) {\n  // TODO remove\n  return eval(code);\n}\n");
    write("src/types.ts", "export interface T {\n  id: number;\n}\n");
    write("coverage/lcov.info", "SF:src/a.ts\nDA:1,1\nDA:2,1\nBRDA:2,0,0,1\nBRDA:2,0,1,0\nDA:3,0\nend_of_record\n");

    write(
      "reports/junit.xml",
      '<testsuite name="u"><testcase name="a" time="0.1"/><testcase name="b"><failure message="x"/></testcase><testcase name="c"><skipped/></testcase></testsuite>',
    );

    write(
      "reports/lint.sarif",
      JSON.stringify({
        version: "2.1.0",
        runs: [
          {
            tool: { driver: { name: "Other", rules: [{ id: "X1", shortDescription: { text: "x" } }] } },
            results: [
              {
                ruleId: "X1",
                level: "warning",
                message: { text: "m" },
                locations: [{ physicalLocation: { artifactLocation: { uri: "src/a.ts" }, region: { startLine: 2 } } }],
              },
            ],
          },
        ],
      }),
    );

    write(".gitignore", ".qualis/\n");

    write(
      "qualis.config.json",
      JSON.stringify({
        plugins: ["@qualis/plugin-typescript", "@qualis/plugin-csharp"],
        coverage: { reports: ["coverage/lcov.info"] },
        tests: { reports: ["reports/junit.xml"] },
        externalIssues: { reports: ["reports/lint.sarif"] },
        newCode: { reference: "main" },
        output: { includeSources: true },
      }),
    );

    report = await analyze({ baseDir: root, resolvePluginsFrom: [CLI_DIR], overrides: { testCommands: [] } });
  }, 120_000);

  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("describes every field the analysis writes", () => {
    expect(report.issues.length).toBeGreaterThan(0);
    expect(report.measures.newCode).not.toBeNull();
    expect(strictValidator()(report)).toEqual([]);
  });

  it("describes the fields written without new code and with conditions lacking data", async () => {
    const detached = await analyze({
      baseDir: root,
      resolvePluginsFrom: [CLI_DIR],
      overrides: { testCommands: [], newCodeReference: null, coverageReports: [] },
    });

    expect(detached.analysis.newCodeStatus).toBeDefined();
    expect(strictValidator()(detached)).toEqual([]);
  }, 60_000);

  it("catches a field the schema does not describe", () => {
    const drifted = {
      ...report,
      measures: { ...report.measures, overall: { ...report.measures.overall, undocumented: 1 } },
    };

    expect(strictValidator()(drifted).join("\n")).toMatch(/\/measures\/overall must NOT have unevaluated properties/);
  });

  it("produces SARIF with one result per issue", () => {
    const sarif = toSarif(report) as { runs: { results: unknown[] }[] };

    expect(sarif.runs[0].results).toHaveLength(report.issues.length);
  });
});
