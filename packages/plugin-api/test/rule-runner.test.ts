import { describe, expect, it } from "vitest";
import { RuleRunner, type RuleDefinition, type RuleImplementation } from "../src/index.js";

type Context = { params: Record<string, number | string | boolean>; seen: string[] };

const definition = (id: string): RuleDefinition => ({
  id,
  name: id,
  languages: ["demo"],
  type: "bug",
  severity: "major",
  tags: [],
  enabledByDefault: true,
  effortMinutes: 1,
  description: id,
  rationale: id,
  references: [{ publisher: "IETF", title: "RFC", url: "https://www.rfc-editor.org/" }],
});

describe("RuleRunner", () => {
  const log: string[] = [];
  // A plugin of others may throw anything.
  const notAnError: unknown = "not an error object";
  const rules: RuleImplementation<string, Context>[] = [
    {
      definition: definition("demo:visit"),
      visit: (node, context) => context.seen.push(`${node}:${String(context.params["max"])}`),
      check: (context) => log.push(`check visit ${context.seen.join(",")}`),
    },
    { definition: definition("demo:check"), check: () => log.push("check only") },
    {
      definition: definition("demo:broken"),
      visit: (node) => {
        if (node === "b") {
          throw new Error("cannot read b");
        }
      },
      check: () => {
        throw notAnError;
      },
    },
    { definition: definition("demo:off"), check: () => log.push("never") },
  ];

  it("runs the enabled rules, visits first, checks last, and turns a failure into a diagnostic", () => {
    const diagnostics = new RuleRunner(rules).run(
      [
        { id: "demo:visit", params: { max: 3 } },
        { id: "demo:check", params: {} },
        { id: "demo:broken", params: {} },
      ],
      (_rule, params) => ({ params, seen: [] }),
      (visit) => ["a", "b"].forEach(visit),
    );

    expect(log).toEqual(["check visit a:3,b:3", "check only"]);

    expect(diagnostics).toEqual([
      { level: "error", message: "Rule demo:broken failed: cannot read b" },
      { level: "error", message: "Rule demo:broken failed: not an error object" },
    ]);
  });

  it("does not walk the tree when no enabled rule visits it", () => {
    let walked = false;

    new RuleRunner(rules).run(
      [{ id: "demo:check", params: {} }],
      (_rule, params) => ({ params, seen: [] }),
      () => {
        walked = true;
      },
    );

    expect(walked).toBe(false);
  });
});
