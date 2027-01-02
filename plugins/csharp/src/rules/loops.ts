import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { contains, isFunction, namedChildrenOf, operatorOf } from "../syntax.js";
import { define } from "./define.js";
import { unwrap } from "./expressions.js";
import { assignedNames, sidesOf, statementsOf } from "./values.js";

const LOOPS = new Set(["for_statement", "foreach_statement", "while_statement", "do_statement"]);
const LEAVES = new Set(["break_statement", "return_statement", "throw_statement"]);

/** Whether the body of a loop can go on to the next round before its end. */
const canContinue = (body: Node) => contains(body, (node) => /^(continue|goto|yield)_statement$/.test(node.type));

export const singlePassLoop: Rule = {
  definition: define("single-pass-loop", {
    name: "A loop should be able to run more than once",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports loops whose body always ends with `break`, `return` or `throw`.",
    rationale:
      "The loop stops in its first round, so only the first element is handled. Often the exit was meant to be inside a condition (CWE-561).",
    exceptions: "A loop that uses `continue` is ignored.",
    noncompliantExample: "while (queue.Count > 0) { Handle(queue.Dequeue()); break; }",
    compliantExample: "while (queue.Count > 0) { if (!Handle(queue.Dequeue())) { break; } }",
    references: [REF.cwe561],
  }),
  visit(node, ctx) {
    const body = LOOPS.has(node.type) ? node.childForFieldName("body") : null;
    const last = body && statementsOf(body).at(-1);

    if (!body || !last || !LEAVES.has(last.type) || canContinue(body)) {
      return;
    }

    ctx.report(last, "This always leaves the loop in its first round.");
  },
};

/** The variables a loop compares to know whether to go on. */
function comparedNames(condition: Node | null): string[] {
  const e = condition && unwrap(condition);

  if (e?.type !== "binary_expression" || !["<", "<=", ">", ">="].includes(operatorOf(e) ?? "")) {
    return [];
  }

  return (sidesOf(e) ?? []).flatMap((side) => (side.type === "identifier" ? [side.text] : []));
}

const updatesOf = (loop: Node) => {
  const body = loop.childForFieldName("body");
  const condition = loop.childForFieldName("condition");

  return namedChildrenOf(loop).filter(
    (child) =>
      child.startIndex > (condition?.startIndex ?? Infinity) &&
      child.id !== body?.id &&
      !isFunction(child) &&
      child.type !== "comment",
  );
};

export const wrongLoopCounter: Rule = {
  definition: define("wrong-loop-counter", {
    name: "A for loop should change the variable it tests",
    type: "bug",
    severity: "critical",
    effortMinutes: 5,
    description: "Reports a `for` whose update changes a variable other than the one its condition compares.",
    rationale:
      "When nothing changes the compared variable, the loop never ends or never starts. It is common in nested loops, where the inner one increments the counter of the outer one (CWE-835).",
    exceptions: "A loop whose body changes the compared variable is ignored.",
    noncompliantExample: "for (var j = 0; j < columns; i++) { Draw(i, j); }",
    compliantExample: "for (var j = 0; j < columns; j++) { Draw(i, j); }",
    references: [REF.cwe835],
  }),
  visit(node, ctx) {
    if (node.type !== "for_statement") {
      return;
    }

    const updates = updatesOf(node);
    const body = node.childForFieldName("body");
    const compared = comparedNames(node.childForFieldName("condition"));
    const updated = assignedNames(updates);
    const changed = new Set([...updated, ...assignedNames(body ? [body] : [])]);
    const [first] = updates;

    if (first && compared.length > 0 && updated.size > 0 && !compared.some((name) => changed.has(name))) {
      ctx.report(first, `The loop tests ${compared.join(" and ")}, which this update does not change.`);
    }
  },
};
