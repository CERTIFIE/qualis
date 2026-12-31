import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";

export const noDebugger: Rule = {
  definition: {
    id: "typescript:no-debugger",
    equivalents: { eslint: ["no-debugger"] },
    name: "debugger statements should be removed",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "minor",
    tags: ["debug", "cwe-489"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports `debugger` statements.",
    rationale:
      "A `debugger` statement invokes any available debugging functionality, pausing execution where a debugger is attached (MDN). Debug code left in a released product is classified by MITRE as active debug code (CWE-489).",
    noncompliantExample: "function total(items) {\n  debugger;\n  return items.reduce(sum, 0);\n}",
    compliantExample: "function total(items) {\n  return items.reduce(sum, 0);\n}",
    references: [REF.mdnDebugger, REF.cwe489],
  },
  visit(node, ctx) {
    if (node.kind === ts.SyntaxKind.DebuggerStatement) {
      ctx.report(node, "Remove this debugger statement.");
    }
  },
};
