import ts from "typescript";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "./context.js";

type Jump = ts.ReturnStatement | ts.ThrowStatement | ts.BreakOrContinueStatement;

const isJump = (node: ts.Node): node is Jump =>
  ts.isReturnStatement(node) || ts.isThrowStatement(node) || ts.isBreakOrContinueStatement(node);

/** True when `node` is inside `finally` and the jump leaves the finally block. */
function escapesFinally(jump: Jump, finallyBlock: ts.Block): boolean {
  if (ts.isReturnStatement(jump) || ts.isThrowStatement(jump)) {
    return true;
  }

  const label = jump.label?.text;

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
    equivalents: { eslint: ["no-unsafe-finally"] },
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
    noncompliantExample:
      "try {\n  return await load();\n} finally {\n  return null; // discards the result and any error\n}",
    compliantExample: "try {\n  return await load();\n} finally {\n  release();\n}",
    references: [REF.mdnFinally, REF.cwe584],
  },
  visit(node, ctx) {
    if (!isJump(node)) {
      return;
    }

    for (let n: ts.Node = node.parent; !ts.isSourceFile(n); n = n.parent) {
      if (ts.isFunctionLike(n) || ts.isClassLike(n)) {
        return;
      }

      if (ts.isBlock(n) && ts.isTryStatement(n.parent) && n.parent.finallyBlock === n) {
        if (escapesFinally(node, n)) {
          ctx.report(
            node,
            "Do not leave a finally block with a control-flow statement; it discards the outcome of try/catch.",
          );
        }

        return;
      }
    }
  },
};

function tryAlwaysJumps({ tryBlock, catchClause, finallyBlock }: ts.TryStatement): boolean {
  if (finallyBlock && alwaysJumps(finallyBlock)) {
    return true;
  }

  return alwaysJumps(tryBlock) && (!catchClause || alwaysJumps(catchClause.block));
}

/** True when executing `statement` can never continue to the next statement. */
function alwaysJumps(statement: ts.Statement): boolean {
  if (ts.isBlock(statement)) {
    const last = statement.statements.at(-1);

    return last !== undefined && alwaysJumps(last);
  }

  if (ts.isIfStatement(statement)) {
    const { thenStatement, elseStatement } = statement;

    return elseStatement !== undefined && alwaysJumps(thenStatement) && alwaysJumps(elseStatement);
  }

  return ts.isTryStatement(statement) ? tryAlwaysJumps(statement) : isJump(statement);
}

const FALLTHROUGH_COMMENT = /falls?\s?through/i;

export const noFallthrough: Rule = {
  definition: {
    id: "typescript:no-fallthrough",
    equivalents: { eslint: ["no-fallthrough"] },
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
    exceptions:
      'Intentional fall-through is accepted when a comment containing "falls through" precedes the next clause. Empty clauses grouping several labels are allowed.',
    noncompliantExample: 'switch (level) {\n  case "warn":\n    notify();\n  case "error":\n    page();\n    break;\n}',
    compliantExample:
      'switch (level) {\n  case "warn":\n    notify();\n    break;\n  case "error":\n    page();\n    break;\n}',
    references: [REF.mdnSwitch, REF.tsNoFallthrough, REF.cwe484],
  },
  visit(node, ctx) {
    if (!ts.isCaseBlock(node)) {
      return;
    }

    for (const [i, clause] of node.clauses.entries()) {
      const next = node.clauses[i + 1];
      const last = clause.statements.at(-1);

      if (!next || !last || alwaysJumps(last)) {
        continue;
      }

      const between = ctx.comments.some(
        (c) => c.pos >= last.end && c.end <= next.getStart(ctx.sf) && FALLTHROUGH_COMMENT.test(c.text),
      );

      if (!between) {
        ctx.report(
          clause.getChildAt(0, ctx.sf),
          "End this case with break, return or throw, or document the fall-through.",
        );
      }
    }
  },
};

/** The statements that run one after the other in a node. */
function sequenceIn(node: ts.Node): readonly ts.Statement[] {
  return ts.isBlock(node) || ts.isSourceFile(node) || ts.isModuleBlock(node) || ts.isCaseOrDefaultClause(node)
    ? node.statements
    : [];
}

/** Whether a statement after a jump does nothing that is lost: hoisted functions, types and empty statements. */
const isHarmless = (s: ts.Statement) =>
  ts.isFunctionDeclaration(s) || ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEmptyStatement(s);

export const noUnreachable: Rule = {
  definition: {
    id: "typescript:no-unreachable",
    equivalents: { eslint: ["no-unreachable"] },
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
    const statements = sequenceIn(node);
    const jump = statements.findIndex((s) => alwaysJumps(s));
    const unreachable = jump === -1 ? undefined : statements.slice(jump + 1).find((s) => !isHarmless(s));

    if (unreachable) {
      ctx.report(unreachable, "This code is unreachable.");
    }
  },
};

export const noEmptyCatch: Rule = {
  definition: {
    id: "typescript:no-empty-catch",
    equivalents: { eslint: ["no-empty"] },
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
    compliantExample:
      "try {\n  cache.write(key, value);\n} catch (e) {\n  // The cache is optional: a failed write only costs a recomputation.\n  log.debug(e);\n}",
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
