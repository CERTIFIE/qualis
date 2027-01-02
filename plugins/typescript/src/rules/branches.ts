import ts from "typescript";
import { REF } from "../references.js";
import { isElseIf } from "../syntax.js";
import type { Rule, RuleContext } from "./context.js";
import { define } from "./define.js";
import { codeOf } from "./values.js";

interface Branch {
  node: ts.Node;
  code: string;
  statements: number;
}

const statementsOf = (node: ts.Statement): readonly ts.Statement[] => (ts.isBlock(node) ? node.statements : [node]);

function branchOf(node: ts.Node, statements: readonly ts.Statement[], ctx: RuleContext): Branch {
  return { node, code: statements.map((s) => codeOf(s, ctx)).join(" "), statements: statements.length };
}

/** The branches of an `if` and of the `else if` after it, and whether one of them always runs. */
function branchesOfIf(node: ts.IfStatement, ctx: RuleContext): { branches: Branch[]; complete: boolean } {
  const branches = [branchOf(node.thenStatement, statementsOf(node.thenStatement), ctx)];
  const otherwise = node.elseStatement;

  if (!otherwise) {
    return { branches, complete: false };
  }

  if (ts.isIfStatement(otherwise)) {
    const rest = branchesOfIf(otherwise, ctx);

    return { branches: [...branches, ...rest.branches], complete: rest.complete };
  }

  return { branches: [...branches, branchOf(otherwise, statementsOf(otherwise), ctx)], complete: true };
}

/** The clauses of a `switch` that hold code, without the `break` that ends them. */
function branchesOfSwitch({ caseBlock }: ts.SwitchStatement, ctx: RuleContext) {
  const filled = caseBlock.clauses.filter((clause) => clause.statements.length > 0);
  const branches = filled.map((clause) => {
    const [only] = clause.statements;
    const inside = clause.statements.length === 1 && only ? statementsOf(only) : clause.statements;

    return branchOf(
      clause,
      inside.filter((s) => !ts.isBreakStatement(s)),
      ctx,
    );
  });

  return { branches, complete: filled.some(ts.isDefaultClause) };
}

function reportDuplicates(
  { branches, complete }: { branches: Branch[]; complete: boolean },
  whole: ts.Node,
  ctx: RuleContext,
) {
  const [first] = branches;

  if (first && complete && first.code !== "" && branches.every((b) => b.code === first.code) && branches.length > 1) {
    ctx.report(whole.getChildAt(0, ctx.sf), "Every branch runs the same code, so the condition has no effect.");

    return;
  }

  const seen = new Map<string, Branch>();

  for (const branch of branches) {
    const same = seen.get(branch.code);

    // One line repeated is often clearer than the conditions joined.
    if (same && branch.statements > 1) {
      const line = ctx.lines.lineOf(same.node.getStart(ctx.sf));

      ctx.report(branch.node, `This branch repeats the code of the one at line ${line}.`);
    } else if (!same) {
      seen.set(branch.code, branch);
    }
  }
}

export const duplicateBranches: Rule = {
  definition: define("duplicate-branches", {
    name: "Branches should not have the same code",
    type: "bug",
    severity: "minor",
    effortMinutes: 10,
    description:
      "Reports an `if` or a `switch` in which every branch runs the same code, and the branches of two or more statements that repeat an earlier one.",
    rationale:
      "Two branches with the same code are usually a copy and paste in which the second was not changed. When they are right, joining their conditions says so.",
    exceptions: "A branch of one statement is ignored unless all the branches are the same.",
    noncompliantExample: "if (member) { price = full; } else { price = full; }",
    compliantExample: "if (member) { price = reduced; } else { price = full; }",
    references: [REF.cwe1041],
  }),
  visit(node, ctx) {
    if (ts.isIfStatement(node) && !isElseIf(node)) {
      reportDuplicates(branchesOfIf(node, ctx), node, ctx);
    } else if (ts.isSwitchStatement(node)) {
      reportDuplicates(branchesOfSwitch(node, ctx), node, ctx);
    } else if (ts.isConditionalExpression(node) && codeOf(node.whenTrue, ctx) === codeOf(node.whenFalse, ctx)) {
      ctx.report(node, "Both sides of this condition give the same value.");
    }
  },
};
