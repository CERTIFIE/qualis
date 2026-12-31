import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { PluginManifest, RuleDefinition, RuleSetting } from "@qualis/schema";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LinterDetector } from "../src/linters/linter-detector.js";
import { LinterRules } from "../src/linters/linter-rules.js";
import { RuleResolver } from "../src/rule-resolver.js";

const resolveRules = RuleResolver.resolve.bind(RuleResolver);

let dir: string;

const rule = (id: string, severity: RuleDefinition["severity"], equivalents?: Record<string, string[]>) => ({
  id,
  name: id,
  languages: ["typescript"],
  type: "bug" as const,
  severity,
  tags: [],
  enabledByDefault: true,
  description: id,
  rationale: id,
  references: [{ publisher: "test", title: id, url: "https://example.com" }],
  ...(equivalents && { equivalents }),
});

const manifest: PluginManifest = {
  id: "ts",
  name: "ts",
  version: "1.0.0",
  apiVersion: 1,
  languages: [{ id: "typescript", name: "TypeScript", extensions: [".ts"] }],
  rules: [
    rule("ts:eval", "critical", { eslint: ["no-eval"] }),
    rule("ts:debugger", "minor", { eslint: ["no-debugger"] }),
    rule("ts:eqeq", "major", { eslint: ["eqeqeq"] }),
    rule("ts:nan", "major", { eslint: ["use-isnan"] }),
    rule("ts:own", "major"),
    { ...rule("ts:strict", "minor", { eslint: ["no-alert"] }), enabledByDefault: false },
  ],
};

const resolve = (settings: Record<string, RuleSetting> = {}) =>
  resolveRules([manifest], settings, LinterRules.read(dir, LinterDetector.detect(dir)));

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "qualis-linter-resolution-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("resolveRules with the project's linter", () => {
  it("keeps the Qualis defaults without a linter", () => {
    const { active, warnings } = resolve();

    expect([...active.keys()]).toEqual(["ts:eval", "ts:debugger", "ts:eqeq", "ts:nan", "ts:own"]);
    expect(warnings).toEqual([]);
  });

  it("follows the linter: off turns the rule off, error raises it to major, warn lowers it to minor", () => {
    writeFileSync(
      path.join(dir, ".eslintrc.json"),
      JSON.stringify({ rules: { "no-eval": "warn", "no-debugger": "error", eqeqeq: "off", "no-alert": 1 } }),
    );

    const { active } = resolve();

    expect(active.get("ts:eval")?.severity).toBe("minor");
    expect(active.get("ts:debugger")?.severity).toBe("major");
    expect(active.has("ts:eqeq")).toBe(false);
    expect(active.get("ts:nan")?.severity).toBe("major");
    expect(active.get("ts:own")?.severity).toBe("major");
    expect(active.get("ts:strict")?.severity).toBe("minor");
  });

  it("keeps a higher Qualis severity for a rule the linter sets to error", () => {
    writeFileSync(path.join(dir, ".eslintrc.json"), JSON.stringify({ rules: { "no-eval": "error" } }));

    expect(resolve().active.get("ts:eval")?.severity).toBe("critical");
  });

  it("lets an explicit setting of qualis.config.json win over the linter", () => {
    writeFileSync(path.join(dir, ".eslintrc.json"), JSON.stringify({ rules: { eqeqeq: "off", "no-eval": "warn" } }));

    const { active } = resolve({ "ts:eqeq": "on", "ts:eval": "blocker" });

    expect(active.get("ts:eqeq")?.severity).toBe("major");
    expect(active.get("ts:eval")?.severity).toBe("blocker");
  });

  it("turns off the overlapping rules of a configuration it could not read, and says so", () => {
    writeFileSync(path.join(dir, "eslint.config.js"), "export default [];");

    const { active, warnings } = resolve();

    expect([...active.keys()]).toEqual(["ts:own"]);

    expect(warnings).toEqual([
      "ESLint is configured (eslint.config.js) but the project is not trusted: its configuration was not read, and " +
        "the 4 Qualis rules it overlaps were not checked. Run with --trust, or import its report with --external.",
    ]);
  });

  it("says when a declarative configuration is not valid", () => {
    writeFileSync(path.join(dir, ".eslintrc.json"), "{ not json");

    expect(resolve().warnings).toEqual([
      "ESLint configuration .eslintrc.json could not be read: the 4 Qualis rules it overlaps were not checked.",
    ]);
  });
});
