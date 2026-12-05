// Reliability rules of the TypeScript plugin; the larger groups are in comparisons, control-flow and promises.
import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, propertyNameText, type Rule } from "./context.js";
import { noCompareNaN, validTypeof, noSelfCompare, noCondAssign } from "./comparisons.js";
import { noUnsafeFinally, noFallthrough, noDuplicateCase, noUnreachable } from "./control-flow.js";
import { noFloatingPromises } from "./promises.js";

export { noFloatingPromises } from "./promises.js";
export { noUnsafeFinally, noFallthrough, noDuplicateCase, noUnreachable } from "./control-flow.js";
export { noCompareNaN, validTypeof, noSelfCompare, noCondAssign } from "./comparisons.js";

export const noDupeKeys: Rule = {
  definition: {
    id: "typescript:no-dupe-keys",
    name: "Object literals should not have duplicate keys",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-563"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports properties defined twice in the same object literal (getter/setter pairs excepted).",
    rationale:
      "Duplicate property names are legal since ES2015, but MDN notes that the later definition overwrites the earlier one. The first value is therefore assigned and never used (CWE-563), which almost always indicates a mistake.",
    noncompliantExample: "const defaults = { timeout: 1000, retries: 3, timeout: 5000 };",
    compliantExample: "const defaults = { timeout: 5000, retries: 3 };",
    references: [REF.mdnDuplicateKeys, REF.cwe563],
  },
  visit(node, ctx) {
    if (!ts.isObjectLiteralExpression(node)) {
      return;
    }

    const seen = new Map<string, "value" | "get" | "set" | "accessor">();

    for (const prop of node.properties) {
      if (ts.isSpreadAssignment(prop) || !prop.name) {
        if (ts.isSpreadAssignment(prop)) {
          // a spread may redefine anything
          seen.clear();
        }

        continue;
      }

      const name = propertyNameText(prop.name);

      if (name === undefined) {
        continue;
      }

      const kind = ts.isGetAccessorDeclaration(prop) ? "get" : ts.isSetAccessorDeclaration(prop) ? "set" : "value";
      const previous = seen.get(name);

      if (previous && !((previous === "get" && kind === "set") || (previous === "set" && kind === "get"))) {
        ctx.report(prop.name, `Duplicate key "${name}"; the earlier value is overwritten.`);
      }

      seen.set(name, previous && previous !== kind && kind !== "value" ? "accessor" : kind);
    }
  },
};

export const noEmptyCatch: Rule = {
  definition: {
    id: "typescript:no-empty-catch",
    name: "Exceptions should not be silently ignored",
    languages: LANGUAGES,
    type: "bug",
    severity: "minor",
    tags: ["error-handling", "cwe-1069", "cwe-390"],
    enabledByDefault: true,
    effortMinutes: 10,
    description: "Reports `catch` blocks that contain neither statements nor a comment.",
    rationale:
      "An empty `catch` hides failures: the program continues in an unknown state and the cause is lost. MITRE describes this as Empty Exception Block (CWE-1069) and Detection of Error Condition Without Action (CWE-390).",
    exceptions: "A comment inside the block documenting why the error can be ignored marks the catch as intentional.",
    noncompliantExample: "try {\n  cache.write(key, value);\n} catch (e) {}",
    compliantExample: "try {\n  cache.write(key, value);\n} catch (e) {\n  // The cache is optional: a failed write only costs a recomputation.\n  log.debug(e);\n}",
    references: [REF.cwe1069, REF.cwe390],
  },
  visit(node, ctx) {
    if (!ts.isCatchClause(node) || node.block.statements.length > 0) {
      return;
    }

    const block = node.block;
    const hasComment = ctx.comments.some((c) => c.pos > block.getStart(ctx.sf) && c.end < block.end);

    if (!hasComment) {
      ctx.report(node.getChildAt(0, ctx.sf), "Handle this exception or explain in a comment why it is ignored.");
    }
  },
};

export const reliabilityRules: Rule[] = [
  noCompareNaN,
  validTypeof,
  noSelfCompare,
  noUnsafeFinally,
  noFallthrough,
  noDuplicateCase,
  noDupeKeys,
  noUnreachable,
  noCondAssign,
  noEmptyCatch,
  noFloatingPromises,
];
