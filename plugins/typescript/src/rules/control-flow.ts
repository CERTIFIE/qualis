// Reliability rules about control flow: finally, fallthrough, duplicate cases, unreachable code.
import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, skipParens, type Rule } from "./context.js";

/** True when `node` is inside `finally` and the jump leaves the finally block. */
function escapesFinally(jump: ts.Node, finallyBlock: ts.Block): boolean {
  if (ts.isReturnStatement(jump) || ts.isThrowStatement(jump)) {
    return true;
  }

  const label = (jump as ts.BreakOrContinueStatement).label?.text;

  for (let n: ts.Node = jump.parent; n !== finallyBlock; n = n.parent) {
    if (label) {
      if (ts.isLabeledStatement(n) && n.label.text === label) {
        return false;
      }
    } else if (ts.isIterationStatement(n, false) || (ts.isBreakStatement(jump) && ts.isSwitchStatement(n))) {
      return false;
    }
  }

  return true;
}

export const noUnsafeFinally: Rule = {
  definition: {
    id: "typescript:no-unsafe-finally",
    name: "Control flow should not leave a finally block",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["error-handling", "cwe-584"],
    enabledByDefault: true,
    effortMinutes: 10,
    description: "Reports `return`, `throw`, `break` and `continue` statements that exit a `finally` block.",
    rationale:
      "MDN explains that a control-flow statement in a `finally` block overrides the effect of a `return` or `throw` in the `try` or `catch` block: a thrown error is silently discarded or a returned value replaced. MITRE describes the same defect as Return Inside Finally Block (CWE-584).",
    noncompliantExample: "try {\n  return await load();\n} finally {\n  return null; // discards the result and any error\n}",
    compliantExample: "try {\n  return await load();\n} finally {\n  release();\n}",
    references: [REF.mdnFinally, REF.cwe584],
  },
  visit(node, ctx) {
    if (!ts.isReturnStatement(node) && !ts.isThrowStatement(node) && !ts.isBreakStatement(node) && !ts.isContinueStatement(node)) {
      return;
    }

    for (let n: ts.Node = node.parent; n && !ts.isSourceFile(n); n = n.parent) {
      if (ts.isFunctionLike(n) || ts.isClassLike(n)) {
        return;
      }

      if (ts.isBlock(n) && ts.isTryStatement(n.parent) && n.parent.finallyBlock === n) {
        if (escapesFinally(node, n)) {
          ctx.report(node, "Do not leave a finally block with a control-flow statement; it discards the outcome of try/catch.");
        }

        return;
      }
    }
  },
};

/** True when executing `statement` can never continue to the next statement. */
function alwaysJumps(statement: ts.Statement): boolean {
  if (ts.isReturnStatement(statement) || ts.isThrowStatement(statement) || ts.isBreakStatement(statement) || ts.isContinueStatement(statement)) {
    return true;
  }

  if (ts.isBlock(statement)) {
    const last = statement.statements[statement.statements.length - 1];

    return last !== undefined && alwaysJumps(last);
  }

  if (ts.isIfStatement(statement)) {
    return statement.elseStatement !== undefined && alwaysJumps(statement.thenStatement) && alwaysJumps(statement.elseStatement);
  }

  if (ts.isTryStatement(statement)) {
    if (statement.finallyBlock && alwaysJumps(statement.finallyBlock)) {
      return true;
    }

    return alwaysJumps(statement.tryBlock) && (!statement.catchClause || alwaysJumps(statement.catchClause.block));
  }

  return false;
}

const FALLTHROUGH_COMMENT = /falls?\s?through/i;

export const noFallthrough: Rule = {
  definition: {
    id: "typescript:no-fallthrough",
    name: "Switch cases should not fall through",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-484"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports non-empty `case` clauses whose statements can reach the next clause without `break`, `return`, `throw` or `continue`.",
    rationale:
      "Without a jump statement, execution continues into the next `case` regardless of its label (MDN). Accidental fall-through is a classic defect (CWE-484, Omitted Break Statement in Switch); TypeScript offers the `noFallthroughCasesInSwitch` compiler option for the same reason.",
    exceptions: "Intentional fall-through is accepted when a comment containing \"falls through\" precedes the next clause. Empty clauses grouping several labels are allowed.",
    noncompliantExample: "switch (level) {\n  case \"warn\":\n    notify();\n  case \"error\":\n    page();\n    break;\n}",
    compliantExample: "switch (level) {\n  case \"warn\":\n    notify();\n    break;\n  case \"error\":\n    page();\n    break;\n}",
    references: [REF.mdnSwitch, REF.tsNoFallthrough, REF.cwe484],
  },
  visit(node, ctx) {
    if (!ts.isCaseBlock(node)) {
      return;
    }

    const clauses = node.clauses;

    for (let i = 0; i < clauses.length - 1; i++) {
      const clause = clauses[i]!;
      const last = clause.statements[clause.statements.length - 1];

      if (!last || alwaysJumps(last)) {
        continue;
      }

      const next = clauses[i + 1]!;
      const between = ctx.comments.some((c) => c.pos >= last.end && c.end <= next.getStart(ctx.sf) && FALLTHROUGH_COMMENT.test(c.text));

      if (!between) {
        ctx.report(clause.getChildAt(0, ctx.sf), "End this case with break, return or throw, or document the fall-through.");
      }
    }
  },
};

export const noDuplicateCase: Rule = {
  definition: {
    id: "typescript:no-duplicate-case",
    name: "Switch statements should not have duplicate case labels",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-561"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports `case` clauses whose expression is textually identical to an earlier clause of the same `switch`.",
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

      if (seen.has(key)) {
        ctx.report(clause.expression, `Duplicate case label; the clause at line ${ctx.lines.lineOf(seen.get(key)!.getStart(ctx.sf))} already handles it.`);
      } else {
        seen.set(key, clause);
      }
    }
  },
};

export const noUnreachable: Rule = {
  definition: {
    id: "typescript:no-unreachable",
    name: "Code after return, throw, break or continue should be removed",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-561"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports statements that follow a `return`, `throw`, `break` or `continue` in the same block.",
    rationale:
      "Statements placed after an unconditional jump can never execute (Dead Code, CWE-561). They often reveal a logic error such as a misplaced `return`. TypeScript reports the same condition unless `allowUnreachableCode` is enabled.",
    exceptions: "Function declarations (which are hoisted) and type declarations are not reported.",
    noncompliantExample: "function save(user) {\n  return repository.save(user);\n  audit(user);\n}",
    compliantExample: "function save(user) {\n  audit(user);\n  return repository.save(user);\n}",
    references: [REF.tsAllowUnreachable, REF.cwe561],
  },
  visit(node, ctx) {
    const statements = ts.isBlock(node) || ts.isSourceFile(node) || ts.isModuleBlock(node)
      ? node.statements
      : ts.isCaseClause(node) || ts.isDefaultClause(node)
        ? node.statements
        : undefined;

    if (!statements) {
      return;
    }

    for (let i = 0; i < statements.length - 1; i++) {
      if (!alwaysJumps(statements[i]!)) {
        continue;
      }

      const unreachable = statements
        .slice(i + 1)
        .find((s) => !ts.isFunctionDeclaration(s) && !ts.isInterfaceDeclaration(s) && !ts.isTypeAliasDeclaration(s) && !ts.isEmptyStatement(s));

      if (unreachable) {
        ctx.report(unreachable, "This code is unreachable.");
      }

      return;
    }
  },
};
