// The shape of the code: long or deep functions, copies, conditions that say less than they seem to.
import ts from "typescript";
import { Maintainability, MAINTAINABILITY_RULES } from "@qualis/plugin-api";
import { isElseIf, skipParens } from "../syntax.js";
import { headOf, type Rule, type RuleContext } from "./context.js";
import { define } from "./define.js";
import { codeOf } from "./values.js";

/** A function of 102 lines. */
const LONG = ["function report(order) {", ...Array.from({ length: 100 }, (_, i) => `  print(order.line${i});`), "}"];

export const functionTooLong: Rule = {
  definition: define("function-too-long", {
    ...MAINTAINABILITY_RULES["function-too-long"],
    equivalents: { eslint: ["max-lines-per-function"] },
    noncompliantExample: LONG.join("\n"),
    compliantExample: "function report(order) {\n  printHeader(order);\n  order.lines.forEach(printLine);\n}",
  }),
  check(ctx) {
    for (const { fn, message } of Maintainability.longFunctions(ctx.functions, Number(ctx.params["max"] ?? 100))) {
      ctx.report(headOf(fn, ctx), message);
    }
  },
};

export const nestingTooDeep: Rule = {
  definition: define("nesting-too-deep", {
    ...MAINTAINABILITY_RULES["nesting-too-deep"],
    equivalents: { eslint: ["max-depth"] },
    noncompliantExample:
      "function pay(orders) {\n  for (const order of orders) {\n    if (order.open) {\n      for (const line of order.lines) {\n        if (line.due) {\n          while (line.rest > 0) {\n            line.rest -= take(line);\n          }\n        }\n      }\n    }\n  }\n}",
    compliantExample:
      "function pay(orders) {\n  for (const order of orders.filter((o) => o.open)) {\n    order.lines.filter((line) => line.due).forEach(payLine);\n  }\n}",
  }),
  check(ctx) {
    for (const { fn, message } of Maintainability.deepFunctions(ctx.functions, Number(ctx.params["max"] ?? 4))) {
      ctx.report(headOf(fn, ctx), message);
    }
  },
};

export const duplicateFunction: Rule = {
  definition: define("duplicate-function", {
    ...MAINTAINABILITY_RULES["duplicate-function"],
    noncompliantExample:
      "function price(order) {\n  const net = order.net;\n  const tax = net * order.rate;\n\n  return net + tax;\n}\n\nfunction total(order) {\n  const net = order.net;\n  const tax = net * order.rate;\n\n  return net + tax;\n}",
    compliantExample:
      "function price(order) {\n  const net = order.net;\n  const tax = net * order.rate;\n\n  return net + tax;\n}\n\nfunction total(orders) {\n  return orders.reduce((sum, order) => sum + price(order), 0);\n}",
  }),
  check(ctx) {
    // `this` and the names around a function are the same only in the same class or object.
    const keyOf = ({ node }: RuleContext["functions"][number]) =>
      [
        ts.isMethodDeclaration(node) || ts.isAccessor(node) ? node.parent.pos : "",
        ...node.parameters.map((parameter) => codeOf(parameter, ctx)),
        node.body && codeOf(node.body, ctx),
      ].join("\n");

    for (const { fn, message } of Maintainability.sameFunctions(ctx.functions, keyOf)) {
      ctx.report(headOf(fn, ctx), message);
    }
  },
};

const statementsOf = (node: ts.Statement): readonly ts.Statement[] => (ts.isBlock(node) ? node.statements : [node]);

/** The only statement of a branch. */
function onlyStatement(branch: ts.Statement): ts.Statement | undefined {
  const [first, ...others] = statementsOf(branch);

  return others.length === 0 ? first : undefined;
}

export const mergeableIf: Rule = {
  definition: define("mergeable-if", {
    ...MAINTAINABILITY_RULES["mergeable-if"],
    noncompliantExample: "if (user) {\n  if (user.active) {\n    greet(user);\n  }\n}",
    compliantExample: "if (user && user.active) {\n  greet(user);\n}",
  }),
  visit(node, ctx) {
    if (!ts.isIfStatement(node) || node.elseStatement) {
      return;
    }

    const inner = onlyStatement(node.thenStatement);

    if (!inner || !ts.isIfStatement(inner) || inner.elseStatement) {
      return;
    }

    const first = ctx.lines.lineOf(node.thenStatement.getStart(ctx.sf));
    const last = ctx.lines.lineOf(inner.getStart(ctx.sf));
    const isExplained = ctx.comments.some((c) => c.startLine >= first && c.startLine <= last);

    if (!isExplained) {
      ctx.report(inner.getFirstToken(ctx.sf) ?? inner, "Merge this if with the one around it, with &&.");
    }
  },
};

/** `true` or `false`, when an expression is one of them. */
function booleanOf(node: ts.Expression | undefined): boolean | undefined {
  const value = node && skipParens(node).kind;

  if (value === ts.SyntaxKind.TrueKeyword) {
    return true;
  }

  return value === ts.SyntaxKind.FalseKeyword ? false : undefined;
}

/** What a branch returns, when it only returns `true` or `false`. */
function returned(branch: ts.Statement | undefined): boolean | undefined {
  const statement = branch && onlyStatement(branch);

  return statement && ts.isReturnStatement(statement) ? booleanOf(statement.expression) : undefined;
}

/** The statements before and after an `if`. */
function around(node: ts.IfStatement): [before: ts.Statement | undefined, after: ts.Statement | undefined] {
  const { parent } = node;
  const siblings = ts.isBlock(parent) || ts.isSourceFile(parent) ? parent.statements : undefined;
  const index = siblings?.indexOf(node) ?? -1;

  return [siblings?.[index - 1], siblings?.[index + 1]];
}

/** What an `if` or a `?:` gives in its two cases. */
function casesOf(node: ts.Node): (boolean | undefined)[] {
  if (ts.isConditionalExpression(node)) {
    return [booleanOf(node.whenTrue), booleanOf(node.whenFalse)];
  }

  if (!ts.isIfStatement(node) || isElseIf(node)) {
    return [];
  }

  const [before, after] = around(node);

  // The last of a list of checks that leave early reads better like the others.
  if (!node.elseStatement && before && ts.isIfStatement(before)) {
    return [];
  }

  return [returned(node.thenStatement), returned(node.elseStatement ?? after)];
}

export const booleanBranches: Rule = {
  definition: define("boolean-branches", {
    ...MAINTAINABILITY_RULES["boolean-branches"],
    equivalents: { eslint: ["no-unneeded-ternary"] },
    exceptions: "The last of several `if` that return one after the other is ignored.",
    noncompliantExample:
      "function isAdult(age) {\n  if (age >= 18) {\n    return true;\n  } else {\n    return false;\n  }\n}",
    compliantExample: "function isAdult(age) {\n  return age >= 18;\n}",
  }),
  visit(node, ctx) {
    const [yes, no] = casesOf(node);

    if (yes !== undefined && no === !yes) {
      const place = ts.isIfStatement(node) ? (node.getFirstToken(ctx.sf) ?? node) : node;

      ctx.report(place, `Use the condition${yes ? "" : ", negated,"} in place of true and false.`);
    }
  },
};

/** Where a text is only a name: a module, a type, an attribute of JSX, `"use strict"`. */
const isName = ({ parent }: ts.Node) =>
  ts.isImportDeclaration(parent) ||
  ts.isExportDeclaration(parent) ||
  ts.isExternalModuleReference(parent) ||
  ts.isLiteralTypeNode(parent) ||
  ts.isJsxAttribute(parent) ||
  ts.isExpressionStatement(parent);

export const repeatedText: Rule = {
  definition: define("repeated-text", {
    ...MAINTAINABILITY_RULES["repeated-text"],
    exceptions: 'Names of modules, types, statements such as `"use strict"` and the attributes of JSX are ignored.',
    noncompliantExample:
      'save("orders-pending");\nload("orders-pending");\nclear("orders-pending");\nprint("orders-pending");',
    compliantExample:
      'const PENDING = "orders-pending";\n\nsave(PENDING);\nload(PENDING);\nclear(PENDING);\nprint(PENDING);',
  }),
  check(ctx) {
    const texts: { key: string; place: ts.Node }[] = [];
    const visit = (node: ts.Node) => {
      if (ts.isStringLiteralLike(node) && !isName(node)) {
        texts.push({ key: node.text, place: node });
      }

      ts.forEachChild(node, visit);
    };

    visit(ctx.sf);
    const limits = { max: Number(ctx.params["max"] ?? 3), length: Number(ctx.params["length"] ?? 10) };

    for (const { place, message } of Maintainability.repeatedTexts(texts, limits)) {
      ctx.report(place, message);
    }
  },
};
