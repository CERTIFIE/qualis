import ts from "typescript";
import { REF } from "../references.js";
import { globalName } from "./callees.js";
import type { Rule, RuleContext } from "./context.js";
import { define } from "./define.js";
import { simpleName } from "./expressions.js";
import { containsNode } from "./values.js";

const isTimerCall = (node: ts.Node, name: string): node is ts.CallExpression =>
  ts.isCallExpression(node) && globalName(node.expression) === name;

/** The name of the variable or member that keeps a timer; `null` when nothing does, undefined when it goes elsewhere. */
function keptIn({ parent }: ts.CallExpression): string | null | undefined {
  if (ts.isExpressionStatement(parent)) {
    return null;
  }

  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }

  return ts.isBinaryExpression(parent) ? simpleName(parent.left) : undefined;
}

/** Whether the file gives a variable or member to `clearInterval`. */
const clears = (name: string, ctx: RuleContext) =>
  containsNode(
    ctx.sf,
    (node) =>
      (isTimerCall(node, "clearInterval") || isTimerCall(node, "clearTimeout")) &&
      containsNode(node, (inside) => ts.isIdentifier(inside) && inside.text === name),
  );

const isInFunction = (node: ts.Node) => ts.findAncestor(node, ts.isFunctionLike) !== undefined;

export const unstoppedTimer: Rule = {
  definition: define("unstopped-timer", {
    name: "A repeated timer should be stopped",
    type: "bug",
    severity: "minor",
    effortMinutes: 10,
    description: "Reports `setInterval` in a function when nothing in the file can stop it with `clearInterval`.",
    rationale:
      "Every call of the function starts another timer, which goes on for the life of the page or the process and keeps in memory all that its callback uses (CWE-772).",
    exceptions: "Timers started once at the top of a module, returned, or passed to other code are ignored.",
    noncompliantExample: "export function watch() {\n  setInterval(refresh, 1000);\n}",
    compliantExample:
      "export function watch() {\n  const timer = setInterval(refresh, 1000);\n  return () => clearInterval(timer);\n}",
    references: [REF.mdnSetInterval, REF.cwe772],
  }),
  visit(node, ctx) {
    if (!isTimerCall(node, "setInterval") || !isInFunction(node)) {
      return;
    }

    const name = keptIn(node);

    if (name === null || (name !== undefined && !clears(name, ctx))) {
      ctx.report(node, "Nothing stops this timer; keep what setInterval returns and pass it to clearInterval.");
    }
  },
};
