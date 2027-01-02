import ts from "typescript";
import { isFunctionWithBody } from "../functions.js";
import { REF } from "../references.js";
import { skipParens } from "../syntax.js";
import type { Rule, RuleContext } from "./context.js";
import { define } from "./define.js";
import { isAssignment } from "./expressions.js";
import { bindingOf } from "./scopes.js";
import { containsNode, methodCall, typeOf, usesName, writtenBy } from "./values.js";

/** The methods that only strings and arrays have, and give a new value: known without the type of the object. */
const ALWAYS_PURE = new Set(
  "trim trimStart trimEnd toUpperCase toLowerCase padStart padEnd charAt toSorted toReversed toSpliced".split(" "),
);

const PURE_METHODS: Readonly<Record<string, ReadonlySet<string>>> = {
  string: new Set(["replace", "replaceAll", "slice", "substring", "substr", "repeat", "concat", "split", "normalize"]),
  array: new Set(["concat", "slice", "filter", "map", "flat", "flatMap", "join", "with"]),
};

export const ignoredResult: Rule = {
  definition: define("ignored-result", {
    name: "The result of a method that changes nothing should be used",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description:
      "Reports calls such as `text.trim()` or `list.concat(more)` whose result is not used. These methods return a new value and leave the object as it was.",
    rationale: "Without using the result, the call has no effect: the code goes on with the old value (CWE-252).",
    noncompliantExample: "export function clean(name: string) {\n  name.trim();\n  return name;\n}",
    compliantExample: "export function clean(name: string) {\n  return name.trim();\n}",
    references: [REF.mdnStringMethods, REF.cwe252],
  }),
  visit(node, ctx) {
    const call = ts.isExpressionStatement(node) ? methodCall(skipParens(node.expression)) : undefined;

    if (!call) {
      return;
    }

    const isPure = ALWAYS_PURE.has(call.name) || PURE_METHODS[typeOf(call.object, ctx) ?? ""]?.has(call.name);

    if (isPure) {
      ctx.report(node, `${call.name}() returns a new value and changes nothing; use what it returns.`);
    }
  },
};

const COLLECTIONS = new Set(["Array", "Map", "Set", "WeakMap", "WeakSet"]);

/** `[]`, `new Map()`: a collection made here, which nothing else knows. */
function isNewCollection(node: ts.Expression | undefined): boolean {
  return (
    node !== undefined &&
    (ts.isArrayLiteralExpression(node) ||
      (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && COLLECTIONS.has(node.expression.text)))
  );
}

const WRITES = new Set(["push", "unshift", "add", "set", "delete", "clear", "fill", "splice", "sort", "reverse"]);

/** Whether a use of a collection only changes it: `list.push(x);`, `list[0] = x;`, `list = [];`. */
function onlyWrites(use: ts.Identifier): boolean {
  const { parent } = use;
  const holder = parent.parent;

  if (ts.isPropertyAccessExpression(parent) && WRITES.has(parent.name.text)) {
    return ts.isCallExpression(holder) && holder.expression === parent && ts.isExpressionStatement(holder.parent);
  }

  const target = ts.isElementAccessExpression(parent) && parent.expression === use ? parent : use;

  return isAssignment(target.parent) && target.parent.left === target && ts.isExpressionStatement(target.parent.parent);
}

/** The uses of a variable in the file, its declaration aside. */
function usesOf(name: ts.Identifier, ctx: RuleContext): ts.Identifier[] {
  const uses: ts.Identifier[] = [];

  containsNode(ctx.sf, (node) => {
    if (ts.isIdentifier(node) && node !== name && node.text === name.text) {
      const isMember = ts.isPropertyAccessExpression(node.parent) && node.parent.name === node;

      // A shorthand property reads the variable, and resolves to the property it declares.
      if (!isMember && (ts.isShorthandPropertyAssignment(node.parent) || bindingOf(node, ctx) === name.parent)) {
        uses.push(node);
      }
    }

    return false;
  });

  return uses;
}

const isExported = (declaration: ts.VariableDeclaration) =>
  (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Export) !== 0;

export const unreadCollection: Rule = {
  definition: define("unread-collection", {
    name: "A collection that is filled should also be read",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports arrays, maps and sets created in the file that get elements and are never read.",
    rationale:
      "Filling a collection nobody reads is work without an effect. Often the code that should use it is missing, or uses another collection by mistake (CWE-563).",
    noncompliantExample:
      "export function check(rows: string[]) {\n  const errors: string[] = [];\n  rows.forEach((row) => {\n    errors.push(row);\n  });\n  return true;\n}",
    compliantExample:
      "export function check(rows: string[]) {\n  const errors: string[] = [];\n  rows.forEach((row) => {\n    errors.push(row);\n  });\n  return errors.length === 0;\n}",
    references: [REF.cwe563],
  }),
  visit(node, ctx) {
    if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !isNewCollection(node.initializer)) {
      return;
    }

    const uses = isExported(node) ? [] : usesOf(node.name, ctx);

    if (uses.length > 0 && uses.every(onlyWrites)) {
      ctx.report(node.name, `"${node.name.text}" is filled but never read.`);
    }
  },
};

/** The statement that replaces a parameter before any code reads it. */
function overwriteOf(name: string, statements: readonly ts.Statement[]): ts.Expression | undefined {
  const first = statements.find((statement) => usesName(statement, name));
  const e = first && ts.isExpressionStatement(first) ? first.expression : undefined;

  if (!e || !isAssignment(e)) {
    return undefined;
  }

  const target = writtenBy(e);

  return target && ts.isIdentifier(target) && target.text === name && !usesName(e.right, name) ? e : undefined;
}

export const overwrittenParameter: Rule = {
  definition: define("overwritten-parameter", {
    name: "A parameter should be read before it is replaced",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports parameters that get a new value before the function reads the one it was called with.",
    rationale:
      "What the caller passed is lost, so the parameter has no effect. Either the assignment is a mistake or the parameter should not exist (CWE-563).",
    noncompliantExample: `export function greet(name: string) {\n  name = 'world';\n  return \`Hello \${name}\`;\n}`,
    compliantExample: `export function greet(name: string) {\n  return \`Hello \${name}\`;\n}`,
    references: [REF.cwe563],
  }),
  visit(node, ctx) {
    if (!isFunctionWithBody(node) || !node.body || !ts.isBlock(node.body) || usesName(node.body, "arguments")) {
      return;
    }

    for (const { name } of node.parameters) {
      const overwrite = ts.isIdentifier(name) ? overwriteOf(name.text, node.body.statements) : undefined;

      if (overwrite) {
        ctx.report(overwrite, `The value passed for "${name.getText(ctx.sf)}" is replaced before it is read.`);
      }
    }
  },
};
