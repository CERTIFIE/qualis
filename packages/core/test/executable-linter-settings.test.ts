import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ExecutableLinterSettings } from "../src/linters/executable-linter-settings.js";

const fromRepository = createRequire(import.meta.url);
let dir: string;

/** Installs a package of the repository in the test project, as `npm install` would. */
const install = (name: string) => {
  const root = path.dirname(fromRepository.resolve(`${name}/package.json`));

  mkdirSync(path.join(dir, "node_modules"), { recursive: true });
  symlinkSync(root, path.join(dir, "node_modules", name), "dir");
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "qualis-executable-linter-"));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "p", type: "module" }));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("ExecutableLinterSettings", () => {
  it("asks the project's ESLint for the rules of its flat configuration", async () => {
    install("eslint");

    writeFileSync(
      path.join(dir, "eslint.config.mjs"),
      'export default [{ rules: { "no-eval": "warn" } }, { files: ["**/*.ts"], rules: { eqeqeq: "error" } }];',
    );

    const rules = await ExecutableLinterSettings.rules(dir, {
      linter: "eslint",
      file: "eslint.config.mjs",
      executable: true,
    });

    expect(rules).toMatchObject({ "no-eval": [1, { allowIndirect: false }], eqeqeq: [2, "always"] });
  }, 30_000);

  it("asks the project's Oxlint for the rules of its configuration", async () => {
    install("oxlint");

    writeFileSync(
      path.join(dir, "oxlint.config.ts"),
      'export default { categories: {}, rules: { "no-eval": "warn", "typescript/no-floating-promises": "off" } };',
    );

    const rules = await ExecutableLinterSettings.rules(dir, {
      linter: "oxlint",
      file: "oxlint.config.ts",
      executable: true,
    });

    expect(rules).toMatchObject({ "no-eval": "warn" });
  }, 30_000);

  it("reads nothing when the linter is not installed in the project", async () => {
    writeFileSync(path.join(dir, "eslint.config.mjs"), "export default [];");

    await expect(
      ExecutableLinterSettings.rules(dir, { linter: "eslint", file: "eslint.config.mjs", executable: true }),
    ).resolves.toBeNull();

    await expect(
      ExecutableLinterSettings.rules(dir, { linter: "oxlint", file: "oxlint.config.ts", executable: true }),
    ).resolves.toBeNull();
  });

  it("reads nothing for a configuration that fails", async () => {
    install("eslint");
    writeFileSync(path.join(dir, "eslint.config.mjs"), 'throw new Error("broken");');

    await expect(
      ExecutableLinterSettings.rules(dir, { linter: "eslint", file: "eslint.config.mjs", executable: true }),
    ).resolves.toBeNull();
  }, 30_000);
});
