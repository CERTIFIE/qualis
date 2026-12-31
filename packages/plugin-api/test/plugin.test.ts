import { describe, expect, it } from "vitest";
import { defineRule, definePlugin, manifestOf, type RuleDefinition } from "../src/index.js";

const rule: RuleDefinition = defineRule({
  id: "demo:rule",
  name: "Rule",
  languages: ["demo"],
  type: "bug",
  severity: "major",
  tags: [],
  enabledByDefault: true,
  effortMinutes: 5,
  description: "Reports.",
  rationale: "Because.",
  references: [{ publisher: "IETF", title: "RFC", url: "https://www.rfc-editor.org/" }],
});

describe("manifestOf", () => {
  it("is the plugin without its functions, with the optional fields it sets", () => {
    const plugin = definePlugin({
      apiVersion: 1,
      kind: "rule-pack",
      id: "demo",
      name: "Demo",
      version: "1.0.0",
      description: "A demo.",
      homepage: "https://example.com",
      languages: [{ id: "demo", name: "Demo", extensions: [".demo"] }],
      rules: [rule],
      analyzeFile: () => ({ issues: [] }),
    });

    expect(manifestOf(plugin)).toEqual({
      apiVersion: 1,
      kind: "rule-pack",
      id: "demo",
      name: "Demo",
      version: "1.0.0",
      description: "A demo.",
      homepage: "https://example.com",
      languages: [{ id: "demo", name: "Demo", extensions: [".demo"] }],
      rules: [rule],
    });
  });

  it("leaves out the optional fields a plugin does not set", () => {
    const manifest = manifestOf(
      definePlugin({
        apiVersion: 1,
        id: "demo",
        name: "Demo",
        version: "1.0.0",
        languages: [],
        rules: [],
        analyzeFile: () => ({
          issues: [],
          measures: {
            lines: 0,
            ncloc: 0,
            commentLines: 0,
            functions: 0,
            classes: 0,
            statements: 0,
            complexity: 0,
            cognitiveComplexity: 0,
          },
        }),
      }),
    );

    expect(Object.keys(manifest)).toEqual(["apiVersion", "id", "name", "version", "languages", "rules"]);
  });
});
