import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { FUNCTION_TYPES, operatorOf } from "../syntax.js";
import { define } from "./define.js";
import { invocation, unwrap } from "./expressions.js";
import { declarationOf } from "./tasks.js";
import { sidesOf } from "./values.js";

/** What a number can hold: whole numbers, decimal fractions (`decimal`), or binary ones (`double`, `float`). */
type NumberKind = "whole" | "decimal" | "binary";

const KINDS: Readonly<Record<string, NumberKind>> = {
  ...Object.fromEntries("byte sbyte short ushort int uint long ulong".split(" ").map((type) => [type, "whole"])),
  decimal: "decimal",
  double: "binary",
  float: "binary",
};

const kindOfType = (type: Node | null | undefined): NumberKind | undefined => KINDS[type?.text.replace("?", "") ?? ""];

const ARITHMETIC = new Set(["+", "-", "*", "/", "%"]);

/** The kind of the result of an operation: the wider of its two sides, when both are known. */
function kindOfOperation(node: Node): NumberKind | undefined {
  const kinds = (sidesOf(node) ?? []).map(kindOf);

  if (!ARITHMETIC.has(operatorOf(node) ?? "") || kinds.length === 0) {
    return undefined;
  }

  if (kinds.includes("binary")) {
    return "binary";
  }

  if (kinds.includes(undefined)) {
    return undefined;
  }

  return kinds.includes("decimal") ? "decimal" : "whole";
}

/** The kind of an expression, from its literals and the types declared in the file; undefined when not known. */
function kindOf(node: Node): NumberKind | undefined {
  const e = unwrap(node);

  switch (e.type) {
    case "integer_literal":
      return "whole";
    case "real_literal":
      return /m$/i.test(e.text) ? "decimal" : "binary";
    case "cast_expression":
      return kindOfType(e.childForFieldName("type"));
    case "identifier": {
      const declared = declarationOf(e.text, e);

      if (declared?.type?.type !== "implicit_type") {
        return kindOfType(declared?.type);
      }

      // `var a = a + 1` inside a lambda names another variable: only a literal says the type.
      return declared.initializer?.type.endsWith("_literal") ? kindOf(declared.initializer) : undefined;
    }
    case "binary_expression":
      return kindOfOperation(e);
    default:
      return undefined;
  }
}

const ROUNDING = new Set(["Round", "Ceiling", "Floor", "Truncate"]);

/** The type a function gives back. */
function returnType(node: Node): Node | null {
  for (let p = node.parent; p; p = p.parent) {
    if (FUNCTION_TYPES.has(p.type)) {
      return p.childForFieldName("returns") ?? p.childForFieldName("type");
    }
  }

  return null;
}

/** The kind of number the code around an expression expects from it. */
function expectedFrom(node: Node): NumberKind | undefined {
  const parent = node.parent;

  switch (parent?.type) {
    case "parenthesized_expression":
      return expectedFrom(parent);
    case "variable_declarator":
      return kindOfType(parent.parent?.childForFieldName("type"));
    case "cast_expression":
      return kindOfType(parent.childForFieldName("type"));
    case "assignment_expression": {
      const left = parent.childForFieldName("left");

      return left ? kindOf(left) : undefined;
    }
    case "return_statement":
    case "arrow_expression_clause":
      return kindOfType(returnType(parent));
    case "argument": {
      const call = parent.parent?.parent;
      const { receiver, name } = call ? invocation(call) : { receiver: null, name: undefined };

      return receiver?.text === "Math" && ROUNDING.has(name ?? "") ? "binary" : undefined;
    }
    case "binary_expression":
      return kindOfOperation(parent) === "whole" ? expectedFrom(parent) : kindOfOperation(parent);
    default:
      return undefined;
  }
}

export const wholeDivision: Rule = {
  definition: define("whole-division", {
    name: "A division between whole numbers should not be used as a decimal",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description: "Reports divisions between two whole numbers whose result becomes a `double`, `float` or `decimal`.",
    rationale:
      "The division drops the decimals before the conversion: `1 / 2` is 0, also when it goes in a `double`. Convert one of the two numbers first (CWE-682).",
    noncompliantExample: "double Ratio(int done, int total) { return done / total; }",
    compliantExample: "double Ratio(int done, int total) { return (double)done / total; }",
    references: [REF.arithmeticOperators, REF.cwe682],
  }),
  visit(node, ctx) {
    if (node.type !== "binary_expression" || operatorOf(node) !== "/" || kindOf(node) !== "whole") {
      return;
    }

    const expected = expectedFrom(node);

    if (expected === "decimal" || expected === "binary") {
      ctx.report(node, "This division drops the decimals before the conversion; convert one of the two numbers first.");
    }
  },
};

const isArithmetic = (node: Node) => node.type === "binary_expression" && ARITHMETIC.has(operatorOf(node) ?? "");

export const floatEquality: Rule = {
  definition: define("float-equality", {
    name: "Calculated decimal numbers should not be compared for equality",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description:
      "Reports equality tests between `double` or `float` numbers when one of them is the result of a calculation.",
    rationale:
      "Most decimal fractions have no exact binary form, so a calculation gives a slightly different number: `0.1 + 0.2` is not `0.3`. Compare the difference with a small tolerance instead (CWE-1077).",
    exceptions: "`decimal` numbers are ignored: they hold decimal fractions exactly.",
    noncompliantExample: "bool Same(double price) { return price * 1.1 == 11; }",
    compliantExample: "bool Same(double price) { return Math.Abs(price * 1.1 - 11) < 1e-9; }",
    references: [REF.cwe1077],
  }),
  visit(node, ctx) {
    const isTest = node.type === "binary_expression" && ["==", "!="].includes(operatorOf(node) ?? "");

    if (isTest && sidesOf(node)?.some((side) => isArithmetic(side) && kindOf(side) === "binary")) {
      ctx.report(node, "Compare the difference with a small tolerance: a calculated decimal is rarely exact.");
    }
  },
};
