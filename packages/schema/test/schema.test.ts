import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormatsModule from "ajv-formats";
import { describe, expect, it, vi } from "vitest";
import {
  GATE_METRICS,
  ISSUE_TYPES,
  PROJECT_TAGS,
  PHASE_NAMES,
  RATINGS,
  SCHEMA_IDS,
  SCHEMA_NAMES,
  SEVERITIES,
  loadSchema,
} from "../src/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const addFormats = ((addFormatsModule as unknown as { default?: unknown }).default ?? addFormatsModule) as (
  ajv: Ajv2020,
) => Ajv2020;

/** Every schema in one validator, as the core loads them. */
function validator(): Ajv2020 {
  const ajv = addFormats(new Ajv2020({ allErrors: true, strict: false }));

  for (const name of SCHEMA_NAMES) {
    ajv.addSchema(loadSchema(name));
  }

  return ajv;
}

/** The `enum` of a subschema, by JSON Pointer. */
function enumAt(name: (typeof SCHEMA_NAMES)[number], pointer: string): unknown {
  const node = pointer
    .split("/")
    .slice(1)
    .reduce<unknown>((n, key) => (n as Record<string, unknown>)[key], loadSchema(name));

  return (node as { enum: unknown }).enum;
}

describe("the schemas", () => {
  it("compile, each with its $id", () => {
    const ajv = validator();

    for (const name of SCHEMA_NAMES) {
      expect(ajv.getSchema(SCHEMA_IDS[name])).toBeDefined();
    }
  });

  it("give the TypeScript types that are committed (src/types.ts)", () => {
    const check = spawnSync(process.execPath, [path.join(ROOT, "scripts/generate-types.ts"), "--check"], {
      encoding: "utf8",
    });

    expect(check.stderr).toBe("");
    expect(check.status).toBe(0);
  }, 60_000);

  it("list the values the constants hold", () => {
    expect(PROJECT_TAGS).toEqual(enumAt("common", "/$defs/ProjectTag"));
    expect(ISSUE_TYPES).toEqual(enumAt("common", "/$defs/IssueType"));
    expect(SEVERITIES).toEqual(enumAt("common", "/$defs/Severity"));
    expect(RATINGS).toEqual(enumAt("common", "/$defs/Rating"));
    expect(GATE_METRICS).toEqual(enumAt("common", "/$defs/GateMetric"));
    expect(PHASE_NAMES).toEqual(enumAt("report", "/properties/analysis/properties/phases/items/properties/name"));
  });

  it("accept the issue example of the report format page", () => {
    const page = readFileSync(path.join(ROOT, "../../docs/content/report-format.md"), "utf8");
    const example = /```json title="issues\[n\]"\n([\s\S]*?)\n```/.exec(page)?.[1] ?? "";
    const validate = validator().getSchema(`${SCHEMA_IDS.report}#/$defs/Issue`);

    const valid = validate?.(JSON.parse(example));

    expect(validate?.errors ?? null).toBeNull();
    expect(valid).toBe(true);
  });
});

/** The generator run in this process, where the coverage sees it; the files it would write and the folders it would remove. */
async function generate(...args: string[]) {
  const written = new Map<string, string>();
  const removed: string[] = [];

  vi.resetModules();

  vi.doMock("node:fs", async (original) => ({
    ...(await original<typeof import("node:fs")>()),
    mkdirSync: () => undefined,
    rmSync: (folder: string) => removed.push(folder),
    writeFileSync: (file: string, content: string) => written.set(path.relative(ROOT, file), content),
  }));

  vi.stubGlobal(
    "process",
    Object.assign(Object.create(process) as NodeJS.Process, { argv: ["node", "generate-types.ts", ...args] }),
  );

  try {
    await import("../scripts/generate-types.js");
  } finally {
    vi.unstubAllGlobals();
    vi.doUnmock("node:fs");
  }

  return { written, removed };
}

describe("the generator of the types", () => {
  const types = path.join(ROOT, "src/types");

  it("writes the committed files, in place of the folder there was", async () => {
    const { written, removed } = await generate();
    const committed = readdirSync(types).map((name): [string, string] => [
      path.join("src/types", name),
      readFileSync(path.join(types, name), "utf8"),
    ]);

    expect(removed).toEqual([types]);
    expect(Object.fromEntries(written)).toEqual(Object.fromEntries(committed));
  }, 60_000);

  it("writes nothing with --check", async () => {
    const { written, removed } = await generate("--check");

    expect([...written, ...removed]).toEqual([]);
  }, 60_000);
});
