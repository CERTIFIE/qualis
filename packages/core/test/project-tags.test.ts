import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Analyzer, SchemaValidator, SolutionIndexFile } from "../src/index.js";
import { CLI_DIR, write } from "./analyze-test-kit.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-tags-"));
  write(root, "package.json", '{ "name": "shop", "dependencies": { "fastify": "5" } }');
  write(root, "src/old.ts", "export const a = 1;\n");
  write(root, "test/db.test.ts", "export const a = 1;\n");
  write(root, "test/data.sql", "select 1;\n");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

async function analyze(project: object) {
  write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"], project }));

  const report = await Analyzer.analyze({
    baseDir: root,
    resolvePluginsFrom: [CLI_DIR],
    overrides: { dependencies: { enabled: false } },
  });

  expect(SchemaValidator.validate("report", report).errors).toEqual([]);

  return report.project;
}

it("writes in the report what the project is made of, its tests left out", async () => {
  expect(await analyze({ key: "shop", name: "Shop" })).toEqual({
    key: "shop",
    name: "Shop",
    tags: ["backend"],
    tagFiles: { backend: "package.json" },
  });
});

it("lets the configuration decide", async () => {
  expect(await analyze({ key: "shop", name: "Shop", tags: ["database", "api"] })).toEqual({
    key: "shop",
    name: "Shop",
    tags: ["api", "database"],
  });
});

it("gives a solution the tags of its projects", async () => {
  await SolutionIndexFile.write(root, ".qualis", {
    name: "Shop",
    members: [
      { path: "web", key: "web", name: "web", tags: ["frontend"] },
      { path: "db", key: "db", name: "db", tags: ["database", "backend"] },
      { path: "lib", key: "lib", name: "lib" },
    ],
  });

  const index = SolutionIndexFile.read(root);

  expect(index?.tags).toEqual(["frontend", "backend", "database"]);
  expect(index?.members.map((m) => m.tags)).toEqual([["frontend"], ["database", "backend"], undefined]);
  expect(SchemaValidator.validate("solution", index).errors).toEqual([]);
});
