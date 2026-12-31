import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinterDetector } from "../src/linters/linter-detector.js";

let dir: string;

const write = (file: string, content = "{}") => {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), content);
};

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "qualis-linters-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("LinterDetector", () => {
  it("finds no linter in a folder without configuration", () => {
    write("src/index.ts", "export {};");

    expect(LinterDetector.detect(dir)).toEqual([]);
  });

  it("tells executable ESLint configurations from declarative ones", () => {
    write("eslint.config.mjs", "export default [];");
    write(".eslintrc.json");

    expect(LinterDetector.detect(dir)).toEqual([
      { linter: "eslint", file: "eslint.config.mjs", executable: true },
      { linter: "eslint", file: ".eslintrc.json", executable: false },
    ]);
  });

  it("finds the eslintConfig of package.json, and no linter in a package.json without it", () => {
    write("package.json", JSON.stringify({ name: "a" }));
    expect(LinterDetector.detect(dir)).toEqual([]);

    write("package.json", JSON.stringify({ name: "a", eslintConfig: { rules: {} } }));
    expect(LinterDetector.detect(dir)).toEqual([{ linter: "eslint", file: "package.json", executable: false }]);
  });

  it("finds Oxlint configurations", () => {
    write(".oxlintrc.json");
    write("oxlint.config.ts", "export default {};");

    expect(LinterDetector.detect(dir)).toEqual([
      { linter: "oxlint", file: ".oxlintrc.json", executable: false },
      { linter: "oxlint", file: "oxlint.config.ts", executable: true },
    ]);
  });

  it("finds .NET analyzer settings in .editorconfig and .globalconfig, not a plain .editorconfig", () => {
    write(".editorconfig", "root = true\n[*]\nindent_style = space\n");
    expect(LinterDetector.detect(dir)).toEqual([]);

    write(".editorconfig", "[*.cs]\ndotnet_diagnostic.CA5350.severity = none\n");
    write(".globalconfig", "is_global = true\ndotnet_diagnostic.CA2200.severity = error\n");

    expect(LinterDetector.detect(dir)).toEqual([
      { linter: "dotnet", file: ".editorconfig", executable: false },
      { linter: "dotnet", file: ".globalconfig", executable: false },
    ]);
  });

  it("ignores a configuration that is a folder, and a package.json that is not JSON", () => {
    mkdirSync(path.join(dir, ".oxlintrc.json"));
    write("package.json", "{ not json");

    expect(LinterDetector.detect(dir)).toEqual([]);
  });
});
