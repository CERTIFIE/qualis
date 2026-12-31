import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Jsonc } from "../src/linters/jsonc.js";
import { LinterDetector } from "../src/linters/linter-detector.js";
import { LinterRules } from "../src/linters/linter-rules.js";

let dir: string;

const write = (file: string, content: string) => writeFileSync(path.join(dir, file), content);
const read = () => LinterRules.read(dir, LinterDetector.detect(dir));
const noEval = { equivalents: { eslint: ["no-eval"] } };
const unused = { equivalents: { eslint: ["no-unused-vars", "@typescript-eslint/no-unused-vars"] } };
const weakHash = { equivalents: { dotnet: ["CA5350", "CA5351"] } };

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "qualis-linter-rules-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("Jsonc", () => {
  it("reads comments and trailing commas, and keeps them inside strings", () => {
    const text = '{\n  // line\n  "a": "x // y /* z */", /* block */\n  "b": [1, 2,],\n}';

    expect(Jsonc.parse(text)).toEqual({ a: "x // y /* z */", b: [1, 2] });
  });

  it("keeps escaped quotes inside strings", () => {
    expect(Jsonc.parse('{ "a": "say \\"hi\\" // not a comment" }')).toEqual({ a: 'say "hi" // not a comment' });
  });

  it("throws on text that is not JSON", () => {
    expect(() => Jsonc.parse("{ a: }")).toThrow(SyntaxError);
  });
});

describe("LinterRules", () => {
  it("decides nothing without a linter, nor for a rule without equivalents", () => {
    expect(read().decide(noEval)).toBeNull();

    write(".eslintrc.json", JSON.stringify({ rules: { "no-eval": "off" } }));
    expect(read().decide({})).toBeNull();
  });

  it("reads ESLint severities as words, numbers and arrays", () => {
    write(".eslintrc.json", JSON.stringify({ rules: { "no-eval": ["warn", {}], "no-debugger": 0, eqeqeq: 2 } }));
    const rules = read();

    expect(rules.decide(noEval)).toEqual({ linter: "eslint", file: ".eslintrc.json", setting: "warn" });
    expect(rules.decide({ equivalents: { eslint: ["no-debugger"] } })?.setting).toBe("off");
    expect(rules.decide({ equivalents: { eslint: ["eqeqeq"] } })?.setting).toBe("error");
    expect(rules.decide({ equivalents: { eslint: ["no-alert"] } })).toBeNull();
  });

  it("enables a rule when any of its equivalents is on, as the TypeScript version of a core rule", () => {
    write(
      "package.json",
      JSON.stringify({
        eslintConfig: { rules: { "no-unused-vars": "off", "@typescript-eslint/no-unused-vars": "error" } },
      }),
    );

    expect(read().decide(unused)).toEqual({ linter: "eslint", file: "package.json", setting: "error" });
  });

  it("follows only the configuration ESLint itself uses", () => {
    write(".eslintrc.json", JSON.stringify({ rules: { "no-eval": "off" } }));
    write("package.json", JSON.stringify({ eslintConfig: { rules: { "no-eval": "error" } } }));

    expect(read().decide(noEval)?.setting).toBe("off");
  });

  it("reads Oxlint names and levels, with comments", () => {
    write(
      ".oxlintrc.json",
      '{\n  // team choice\n  "rules": { "eslint/no-eval": "deny", "typescript/no-unused-vars": "allow", },\n}',
    );

    const rules = read();

    expect(rules.decide(noEval)).toEqual({ linter: "oxlint", file: ".oxlintrc.json", setting: "error" });
    expect(rules.decide(unused)?.setting).toBe("off");
  });

  it("reads .NET analyzer severities, the .editorconfig before the .globalconfig", () => {
    write(
      ".editorconfig",
      "[*.cs]\ndotnet_diagnostic.CA5350.severity = none\ndotnet_diagnostic.CA5351.severity=suggestion\n",
    );

    write(".globalconfig", "is_global = true\ndotnet_diagnostic.CA5351.severity = error\n");

    const rules = read();

    expect(rules.decide(weakHash)).toEqual({ linter: "dotnet", file: ".editorconfig", setting: "info" });
    expect(rules.decide({ equivalents: { dotnet: ["CA5350"] } })?.setting).toBe("off");
  });

  it("does not know the settings of a configuration it cannot read", () => {
    write("eslint.config.mjs", "export default [];");
    expect(read().decide(noEval)).toEqual({ linter: "eslint", file: "eslint.config.mjs", setting: null });

    rmSync(path.join(dir, "eslint.config.mjs"));
    write(".eslintrc.json", "{ not json");
    expect(read().decide(noEval)).toEqual({ linter: "eslint", file: ".eslintrc.json", setting: null });
  });

  it("follows the rules of an executable configuration of a trusted project", () => {
    write("eslint.config.mjs", "export default [];");

    const trusted = LinterRules.read(
      dir,
      LinterDetector.detect(dir),
      new Map([["eslint.config.mjs", { "no-eval": [0] }]]),
    );

    expect(trusted.decide(noEval)).toEqual({ linter: "eslint", file: "eslint.config.mjs", setting: "off" });
  });

  it("tells an untrusted configuration from one that could not be read", () => {
    write("eslint.config.mjs", "export default [];");

    const configs = LinterDetector.detect(dir);

    expect(LinterRules.read(dir, configs).unreadWarning("eslint.config.mjs", 1)).toBe(
      "ESLint is configured (eslint.config.mjs) but the project is not trusted: its configuration was not read, and " +
        "the Qualis rule it overlaps was not checked. Run with --trust, or import its report with --external.",
    );

    expect(
      LinterRules.read(dir, configs, new Map([["eslint.config.mjs", null]])).unreadWarning("eslint.config.mjs", 2),
    ).toBe(
      "ESLint configuration eslint.config.mjs could not be read: the 2 Qualis rules it overlaps were not checked.",
    );
  });

  it("loads the settings of a project, running nothing when it is not trusted", async () => {
    write(".eslintrc.json", JSON.stringify({ rules: { "no-eval": "off" } }));

    expect((await LinterRules.load(dir, false)).decide(noEval)?.setting).toBe("off");
    expect((await LinterRules.load(dir, true)).decide(noEval)?.setting).toBe("off");

    rmSync(path.join(dir, ".eslintrc.json"));
    write("eslint.config.mjs", "export default [];");

    expect((await LinterRules.load(dir, true)).unread()).toEqual([
      { linter: "eslint", file: "eslint.config.mjs", executable: true },
    ]);
  });

  it("lists the configurations it could not read", () => {
    write("eslint.config.mjs", "export default [];");
    write(".editorconfig", "dotnet_diagnostic.CA5350.severity = none\n");

    expect(read().unread()).toEqual([{ linter: "eslint", file: "eslint.config.mjs", executable: true }]);
  });
});
