// Generates the TypeScript types of src/types/ from the JSON Schemas of schemas/: the
// schemas are the contract, the types follow them. `node scripts/generate-types.ts` writes the files; with `--check`
// it only says whether they are up to date (exit code 1 when not), which the tests use.
//
// The published schemas are not changed: the names the types have always had are given here, by JSON Pointer, to a
// copy of each schema before it is compiled. One file per type, as the rest of the code base does.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { JSONSchema4 } from "json-schema";
import { compile } from "json-schema-to-typescript";

type Schema = Record<string, unknown>;

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCHEMAS = path.join(ROOT, "schemas");
const OUTPUT = path.join(ROOT, "src", "types");
const HEADER =
  "// Generated from the JSON Schemas of schemas/ by scripts/generate-types.ts: do not edit, run `pnpm --filter @qualis/schema generate`.\n";

/** The name of the type of each subschema that has one, by schema and JSON Pointer ("" is the schema itself). */
const NAMES: Record<string, Record<string, string>> = {
  common: {
    "": "CommonDefinitions",
    "/$defs/ExternalRule/properties/external": "ExternalRuleOrigin",
    "/$defs/GateCondition/properties/scope": "MetricScope",
    "/$defs/GateCondition/properties/operator": "GateOperator",
    "/$defs/GateCondition/properties/onNoData": "NoDataPolicy",
    "/$defs/RuleParameter/properties/type": "ParameterType",
  },
  config: {
    "": "QualisConfig",
    "/properties/plugins/items": "PluginReference",
    "/properties/plugins/items/oneOf/2": "ProcessPluginReference",
    "/properties/rules/additionalProperties": "RuleSetting",
  },
  "file-analysis": {
    "": "FileAnalysis",
    "/properties/issues/items": "PluginIssue",
    "/properties/measures": "FileMeasures",
    "/properties/cpdTokens/items": "CpdToken",
    "/properties/diagnostics/items": "PluginDiagnostic",
    "/properties/diagnostics/items/properties/level": "DiagnosticLevel",
  },
  "plugin-manifest": { "": "PluginManifest" },
  "plugin-protocol": { "": "PluginProtocol" },
  report: {
    "": "Report",
    "/properties/rules/items": "ActiveRule",
    "/properties/tool/properties/plugins/items": "PluginInfo",
    "/properties/analysis/properties/phases/items": "AnalysisPhase",
    "/properties/analysis/properties/phases/items/properties/name": "PhaseName",
    "/properties/analysis/properties/vcs/oneOf/1": "VcsInfo",
    "/properties/analysis/properties/newCode/oneOf/1": "NewCodeInfo",
    "/properties/analysis/properties/parameters": "AnalysisParameters",
    "/properties/analysis/properties/newCodeStatus": "NewCodeStatus",
    "/properties/qualityGate": "QualityGateResult",
    "/properties/qualityGate/properties/conditions/items": "QualityGateConditionResult",
    "/properties/duplications/items": "DuplicationGroup",
    "/properties/duplications/items/properties/occurrences/items": "DuplicationOccurrence",
    "/properties/tests/oneOf/1/properties/suites/items": "TestSuite",
    "/properties/tests/oneOf/1/properties/suites/items/properties/cases/items": "TestCase",
    "/properties/tests/oneOf/1/properties/suites/items/properties/cases/items/properties/status": "TestStatus",
    "/properties/diagnostics/items": "Diagnostic",
    "/$defs/OverallMeasures/properties/hotspots/properties/complexity/items": "FunctionRef",
    "/$defs/OverallMeasures/properties/functionStats": "FunctionStatistics",
    "/$defs/OverallMeasures/properties/functionStats/properties/complexityDistribution": "ComplexityDistribution",
    "/$defs/OverallMeasures/properties/functionStats/properties/maintainabilityDistribution/oneOf/1":
      "MaintainabilityDistribution",
    "/$defs/FileReport/properties/coverage": "FileCoverage",
    "/$defs/DependencyReport/properties/manifests/items": "DependencyManifest",
    "/$defs/DependencyReport/properties/sources/items": "DependencySourceStatus",
    "/$defs/DependencyReport/properties/sources/items/properties/id": "DependencySourceId",
    "/$defs/DependencyVulnerability/properties/severity": "VulnerabilitySeverity",
    "/$defs/missingData/properties/runner": "TestRunnerSuggestion",
  },
  solution: { "": "SolutionIndex" },
};

/** The subschemas that repeat one that NAMES names: each becomes a reference to it, so that both get the same type. */
const SAME: Record<string, Record<string, string>> = {
  config: {
    "/properties/dependencies/properties/sources/items":
      "urn:qualis:schema:report:1#/$defs/DependencyReport/properties/sources/items/properties/id",
  },
  "file-analysis": {
    "/$defs/RulePackAnalysis/properties/diagnostics/items": "#/properties/diagnostics/items",
    "/$defs/RulePackAnalysis/properties/issues/items": "#/properties/issues/items",
  },
  report: {
    "/properties/analysis/properties/parameters/properties/dependencies/properties/sources/items":
      "#/$defs/DependencyReport/properties/sources/items/properties/id",
    "/$defs/DependencyVulnerability/properties/cvss/properties/source":
      "#/$defs/DependencyReport/properties/sources/items/properties/id",
    "/$defs/DependencyVulnerability/properties/sources/items":
      "#/$defs/DependencyReport/properties/sources/items/properties/id",
    "/properties/diagnostics/items/properties/level":
      "urn:qualis:schema:file-analysis:1#/properties/diagnostics/items/properties/level",
  },
};

/** Integer and percentage refinements of `number` that TypeScript cannot express: plain `number` in the types. */
const NUMBERS = ["PositiveInt", "NonNegativeInt", "Percent"];

function isSchema(value: unknown): value is Schema {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isJsonSchema(value: unknown): value is JSONSchema4 {
  return isSchema(value);
}

/** Whether a subschema only says "an object", without its properties. */
function isOpenObject(node: Schema): boolean {
  const described = ["properties", "additionalProperties", "patternProperties", "allOf", "anyOf", "oneOf", "$defs"];

  return node["type"] === "object" && !described.some((key) => key in node);
}

/** A member of an object or an item of an array, by the key of a JSON Pointer. */
function child(node: unknown, key: string): unknown {
  if (Array.isArray(node)) {
    const items: unknown[] = node;

    return items[Number(key)];
  }

  return isSchema(node) ? node[key] : undefined;
}

/** The subschema at a JSON Pointer. */
function at(schema: Schema, pointer: string): Schema {
  let node: unknown = schema;

  for (const key of pointer.split("/").slice(1)) {
    node = child(node, key.replaceAll("~1", "/").replaceAll("~0", "~"));
  }

  if (!isSchema(node)) {
    throw new Error(`No subschema at ${pointer}`);
  }

  return node;
}

/** The plain number of a reference to one of NUMBERS; undefined for anything else. */
function plainNumber(ref: unknown): Schema | undefined {
  if (typeof ref !== "string" || !NUMBERS.some((n) => ref.endsWith(`/$defs/${n}`))) {
    return undefined;
  }

  return { type: ref.endsWith("Percent") ? "number" : "integer" };
}

/**
 * The schema without the `title` keyword of its subschemas (a type takes its name from NAMES or its `$defs` key,
 * never from a sentence) and with plain numbers for NUMBERS. Under `properties` and `$defs` the keys are names, kept
 * as they are: a property may be called `title`.
 */
function cleaned(node: unknown, named = false): unknown {
  if (Array.isArray(node)) {
    return node.map((item) => cleaned(item));
  }

  if (!isSchema(node)) {
    return node;
  }

  if (!named && isOpenObject(node)) {
    // Without this an object of any content is typed `{}`, which also accepts a number or a text.
    return { ...node, tsType: `Record<string, ${node.maxProperties === 0 ? "never" : "unknown"}>` };
  }

  const plain = named ? undefined : plainNumber(node["$ref"]);

  if (plain) {
    return plain;
  }

  const entries = Object.entries(node)
    .filter(([key]) => named || key !== "title")
    .filter(([key]) => !(named && NUMBERS.includes(key)))
    .map(([key, value]) => [key, cleaned(value, !named && (key === "properties" || key === "$defs"))]);

  return Object.fromEntries(entries);
}

/**
 * The copy of a schema that is compiled. A rule of a report is a rule of a plugin or of an imported tool (`if`,
 * `then`, `else`, which TypeScript cannot express): it is typed as one shape, the rule of a plugin, whose `external`
 * is set for imported ones.
 */
function prepared(name: string, schema: Schema): Schema {
  const copy = cleaned(schema);

  if (!isSchema(copy)) {
    throw new Error(`${name} is not a schema`);
  }

  if (name === "plugin-protocol") {
    // Only definitions, without a type of its own: an open object, where the generator would say `unknown`.
    Object.assign(copy, { type: "object", additionalProperties: true });
  }

  if (name === "report") {
    const rules = at(copy, "/properties/rules");
    const plugin = at(rules, "/items/else");

    at(plugin, "/allOf/1/properties").external = {
      $ref: "urn:qualis:schema:common:1#/$defs/ExternalRule/properties/external",
    };

    rules.items = plugin;
  }

  for (const [pointer, target] of Object.entries(SAME[name] ?? {})) {
    const node = at(copy, pointer);

    for (const key of Object.keys(node)) {
      delete node[key];
    }

    node.$ref = target;
  }

  for (const [pointer, typeName] of Object.entries(NAMES[name] ?? {})) {
    at(copy, pointer).title = typeName;
  }

  return copy;
}

/** The declarations of a compiled file, by name, each with the comment above it. */
function declarations(code: string): Array<[string, string]> {
  return code
    .split(/\n(?=(?:\/\*\*[\s\S]*?\*\/\n)?export )/)
    .map((part) => part.trim())
    .filter((part) => part.includes("export "))
    .map((part) => [/export (?:interface|type) (\w+)/.exec(part)?.[1] ?? "", part]);
}

/** kebab-case of a type name: `QualityGateResult` → `quality-gate-result`. */
function fileName(typeName: string): string {
  return typeName.replaceAll(/(?<=[a-z0-9])(?=[A-Z])/g, "-").toLowerCase();
}

/** A declaration in a file of its own, importing the other types it uses. */
function typeFile(typeName: string, declaration: string, names: ReadonlySet<string>): string {
  const code = declaration.replaceAll(/\/\*\*[\s\S]*?\*\//g, "");
  const used = [...names]
    .filter((other) => other !== typeName && new RegExp(`\\b${other}\\b`).test(code))
    .sort((a, b) => a.localeCompare(b, "en"));
  const imports = used.map((other) => `import type { ${other} } from "./${fileName(other)}.js";\n`).join("");

  return `${HEADER}${imports}${imports ? "\n" : ""}${declaration}\n`;
}

/** Every type of every schema, by name, the first declaration of each. */
async function generate(): Promise<Map<string, string>> {
  const schemas = readdirSync(SCHEMAS)
    .filter((f) => f.endsWith(".schema.json"))
    .sort((a, b) => a.localeCompare(b, "en"))
    .map((f): [string, Schema] => {
      const schema: unknown = JSON.parse(readFileSync(path.join(SCHEMAS, f), "utf8"));

      if (!isSchema(schema)) {
        throw new Error(`${f} is not a schema`);
      }

      return [f.slice(0, -".schema.json".length), schema];
    });
  const byId = new Map(schemas.map(([name, schema]) => [String(schema.$id), prepared(name, schema)]));
  // The schemas refer to each other by their `$id` (urn:qualis:schema:…), resolved here to the prepared copies.
  const urn = {
    order: 1,
    canRead: /^urn:/i,
    read: (file: { url: string }) => JSON.stringify(byId.get(file.url.split("#")[0] ?? "")),
  };
  const types = new Map<string, string>();

  for (const [name, schema] of schemas) {
    const copy = byId.get(String(schema.$id));

    if (!isJsonSchema(copy)) {
      throw new Error(`${name} is not a schema`);
    }

    const code = await compile(copy, NAMES[name]?.[""] ?? name, {
      bannerComment: "",
      additionalProperties: false,
      // A list that must not be empty is still a list in the code that builds it.
      ignoreMinAndMaxItems: true,
      unreachableDefinitions: true,
      declareExternallyReferenced: true,
      format: true,
      style: { printWidth: 120 },
      $refOptions: { resolve: { urn } },
    });

    for (const [typeName, declaration] of declarations(code)) {
      // The common schema is only a set of definitions: its own (empty) type is not one.
      if (typeName !== "CommonDefinitions" && !types.has(typeName)) {
        types.set(typeName, declaration);
      }
    }
  }

  return types;
}

/** The files of src/types/, by name: one per type and the index that exports them all. */
async function files(): Promise<Map<string, string>> {
  const types = await generate();
  const names = new Set(types.keys());
  const output = new Map<string, string>();

  for (const [typeName, declaration] of types) {
    output.set(`${fileName(typeName)}.ts`, typeFile(typeName, declaration, names));
  }

  const index = [...names]
    .sort((a, b) => a.localeCompare(b, "en"))
    .map((typeName) => `export type { ${typeName} } from "./${fileName(typeName)}.js";\n`)
    .join("");

  output.set("index.ts", `${HEADER}${index}`);

  return output;
}

const expected = await files();

if (process.argv.includes("--check")) {
  const present = readdirSync(OUTPUT).sort((a, b) => a.localeCompare(b, "en"));
  const differ = [...expected].filter(
    ([file, code]) => !present.includes(file) || readFileSync(path.join(OUTPUT, file), "utf8") !== code,
  );
  const extra = present.filter((file) => !expected.has(file));

  if (differ.length > 0 || extra.length > 0) {
    console.error("src/types is not what the schemas give: run `pnpm --filter @qualis/schema generate`.");
    process.exit(1);
  }
} else {
  rmSync(OUTPUT, { recursive: true, force: true });
  mkdirSync(OUTPUT, { recursive: true });

  for (const [file, code] of expected) {
    writeFileSync(path.join(OUTPUT, file), code);
  }
}
