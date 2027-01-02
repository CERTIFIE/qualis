import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { operatorOf } from "../syntax.js";
import { unwrap } from "./expressions.js";
import { define } from "./define.js";
import { codeOf, sidesOf } from "./values.js";

const LOGICAL = new Set(["&&", "||", "??"]);

/** The operators that give nothing useful with the same value on both sides; the compiler reports the comparisons. */
const REDUNDANT = new Set([...LOGICAL, "-", "/", "%", "&", "|", "^"]);

/** The operands of a chain of the same logical operator: `a`, `b` and `c` of `a && b && c`. */
function operandsOf(node: Node, operator: string): Node[] {
  const e = unwrap(node);
  const isSame = e.type === "binary_expression" && operatorOf(e) === operator && LOGICAL.has(operator);

  return isSame ? (sidesOf(e) ?? []).flatMap((side) => operandsOf(side, operator)) : [e];
}

/** Literals, and calls that may give another value the second time. */
const MAY_REPEAT = new Set(["integer_literal", "real_literal", "invocation_expression", "await_expression"]);

export const identicalOperands: Rule = {
  definition: define("identical-operands", {
    name: "Both sides of an operator should not be the same",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description: "Reports `&&`, `||`, `-`, `/` and similar operators that have the same expression on both sides.",
    rationale:
      "The same value twice adds nothing to a condition and gives a constant result in a calculation. It is usually a copy and paste in which one side was not changed.",
    exceptions: "A call is ignored, because it may give another value the second time.",
    noncompliantExample: "var valid = start.Ready && start.Ready;",
    compliantExample: "var valid = start.Ready && end.Ready;",
    references: [REF.cwe1164],
  }),
  visit(node, ctx) {
    const operator = node.type === "binary_expression" ? operatorOf(node) : undefined;

    if (operator === undefined || !REDUNDANT.has(operator)) {
      return;
    }

    const { parent } = node;

    // A longer chain is read once, from its top.
    if (LOGICAL.has(operator) && parent?.type === "binary_expression" && operatorOf(parent) === operator) {
      return;
    }

    const seen = new Set<string>();

    for (const operand of (sidesOf(node) ?? []).flatMap((side) => operandsOf(side, operator))) {
      const code = codeOf(operand);

      if (seen.has(code) && !MAY_REPEAT.has(operand.type)) {
        ctx.report(operand, "This operand is already on the other side of the operator.");
      }

      seen.add(code);
    }
  },
};
