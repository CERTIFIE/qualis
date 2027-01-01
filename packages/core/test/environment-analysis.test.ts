import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { Analyzer } from "../src/index.js";
import { CLI_DIR, git, write } from "./analyze-test-kit.js";

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "qualis-environment-"));
  write(root, "qualis.config.json", JSON.stringify({ plugins: ["@qualis/plugin-typescript"] }));
  write(root, "src/old.ts", "export const a = process.env.OLD;\nexport const b = process.env.MOVED;\n");
  write(root, "src/a.test.ts", "export const t = process.env.ONLY_IN_TESTS;\n");
  write(root, ".env.example", "OLD=a-value-of-the-template\nDOCUMENTED=\n");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

const analyze = async () =>
  (
    await Analyzer.analyze({
      baseDir: root,
      resolvePluginsFrom: [CLI_DIR],
      overrides: { dependencies: { enabled: false }, newCodeReference: "main" },
    })
  ).environment;

const commit = () => {
  git(root, "add", "-A");
  git(root, "commit", "-qm", "work");
};

it("marks the variables the new code adds, not those it moves or writes again", async () => {
  git(root, "init", "-q", "-b", "main");
  // The constant has the name of a variable, but reads nothing.
  write(root, "src/port.ts", "export const PORT = 3000;\n");
  commit();
  git(root, "checkout", "-qb", "feature");
  write(root, "src/old.ts", "export const a = process.env.OLD;\n");
  write(root, "src/moved.ts", "export const b = process.env.MOVED;\n");
  write(root, "src/port.ts", 'export const PORT = process.env.PORT ?? "a-default-value";\n');
  commit();

  write(root, "src/more.py", 'import os\nKEY = os.environ["API_KEY"]\n');

  const environment = await analyze();

  expect(environment).toEqual({
    variables: [
      { name: "API_KEY", hasDefault: false, isNew: true, references: [{ path: "src/more.py", line: 2 }] },
      { name: "DOCUMENTED", hasDefault: false, isNew: false, references: [{ path: ".env.example", line: 2 }] },
      { name: "MOVED", hasDefault: false, isNew: false, references: [{ path: "src/moved.ts", line: 1 }] },
      {
        name: "OLD",
        hasDefault: false,
        isNew: false,
        references: [
          { path: "src/old.ts", line: 1 },
          { path: ".env.example", line: 1 },
        ],
      },
      { name: "PORT", hasDefault: true, isNew: true, references: [{ path: "src/port.ts", line: 1 }] },
    ],
    unnamedReads: [],
  });

  expect(JSON.stringify(environment)).not.toMatch(/a-default-value|a-value-of-the-template/);
});

it("marks every variable that no file of the reference has", async () => {
  git(root, "init", "-q", "-b", "main");
  git(root, "add", "qualis.config.json");
  git(root, "commit", "-qm", "empty");
  git(root, "checkout", "-qb", "feature");

  expect((await analyze())?.variables.map((v) => v.isNew)).toEqual([true, true, true]);
});
