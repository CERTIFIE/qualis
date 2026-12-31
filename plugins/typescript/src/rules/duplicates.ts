import ts from "typescript";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";
import { propertyNameText } from "./expressions.js";

export const noDuplicateCase: Rule = {
  definition: {
    id: "typescript:no-duplicate-case",
    equivalents: { eslint: ["no-duplicate-case"] },
    name: "Switch statements should not have duplicate case labels",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-561"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports `case` clauses whose expression is textually identical to an earlier clause of the same `switch`.",
    rationale:
      "A `switch` runs the first clause whose value strictly equals the discriminant (MDN), so a later clause with the same label can never be selected: it is dead code (CWE-561), and usually a copy-paste mistake hiding the intended value.",
    noncompliantExample: "switch (status) {\n  case 200: ok(); break;\n  case 200: created(); break;\n}",
    compliantExample: "switch (status) {\n  case 200: ok(); break;\n  case 201: created(); break;\n}",
    references: [REF.mdnSwitch, REF.cwe561],
  },
  visit(node, ctx) {
    if (!ts.isCaseBlock(node)) {
      return;
    }

    const seen = new Map<string, ts.CaseClause>();

    for (const clause of node.clauses) {
      if (!ts.isCaseClause(clause)) {
        continue;
      }

      const key = skipParens(clause.expression).getText(ctx.sf).replace(/\s+/g, "");

      const first = seen.get(key);

      if (first) {
        ctx.report(
          clause.expression,
          `Duplicate case label; the clause at line ${ctx.lines.lineOf(first.getStart(ctx.sf))} already handles it.`,
        );
      } else {
        seen.set(key, clause);
      }
    }
  },
};

/** How a key is defined; "accessor" when by both a getter and a setter. */
type KeyKind = "value" | "get" | "set" | "accessor";

function kindOf(property: ts.ObjectLiteralElementLike): KeyKind {
  if (ts.isGetAccessorDeclaration(property)) {
    return "get";
  }

  return ts.isSetAccessorDeclaration(property) ? "set" : "value";
}

/** Whether two definitions of a key are its getter and its setter. */
const isAccessorPair = (previous: KeyKind, kind: KeyKind) =>
  (previous === "get" && kind === "set") || (previous === "set" && kind === "get");

export const noDupeKeys: Rule = {
  definition: {
    id: "typescript:no-dupe-keys",
    equivalents: { eslint: ["no-dupe-keys"] },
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

    const seen = new Map<string, KeyKind>();

    for (const property of node.properties) {
      if (ts.isSpreadAssignment(property)) {
        // A spread may redefine anything.
        seen.clear();
        continue;
      }

      const name = propertyNameText(property.name);

      if (name === undefined) {
        continue;
      }

      const kind = kindOf(property);
      const previous = seen.get(name);

      if (previous && !isAccessorPair(previous, kind)) {
        ctx.report(property.name, `Duplicate key "${name}"; the earlier value is overwritten.`);
      }

      seen.set(name, previous && previous !== kind && kind !== "value" ? "accessor" : kind);
    }
  },
};
