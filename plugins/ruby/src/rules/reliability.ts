import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES, type Rule, type RuleContext } from "../rule.js";
import { childrenOf, isFunction, namedChildrenOf, operatorOf, walk } from "../syntax.js";
import { callsBare, constantName, unwrap } from "./expressions.js";

export const noRescueException: Rule = {
  definition: {
    id: "ruby:no-rescue-exception",
    name: "Exception should not be rescued",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["error-handling", "cwe-396"],
    enabledByDefault: true,
    effortMinutes: 10,
    description: "Reports `rescue Exception` when its code does not raise again.",
    rationale:
      "`Exception` is also the parent of `Interrupt`, `SystemExit`, `NoMemoryError` and `SyntaxError`. Rescuing it stops Ctrl+C and `exit` from working and hides faults of the process itself (CWE-396). A `rescue` without a class takes `StandardError`, which is what a program can handle.",
    exceptions: "A `rescue` that calls `raise`, to clean up and let the error go on, is ignored.",
    noncompliantExample: "begin\n  import(file)\nrescue Exception => e\n  logger.error(e)\nend",
    compliantExample: "begin\n  import(file)\nrescue StandardError => e\n  logger.error(e)\nend",
    references: [REF.rubyException, REF.rubyExceptions, REF.cwe396],
  },
  visit(node, ctx) {
    if (node.type !== "rescue" || !node.isNamed) {
      return;
    }

    const rescued = namedChildrenOf(node.childForFieldName("exceptions")).find((e) => constantName(e) === "Exception");

    if (rescued && !callsBare(node, "raise")) {
      ctx.report(rescued, "Rescue StandardError or a more specific class instead of Exception.");
    }
  },
};

/** Whether a comment stands between the start of a clause and what follows it. */
function hasComment(clause: Node, ctx: RuleContext): boolean {
  const first = clause.startPosition.row + 1;
  const last = (clause.nextSibling ?? clause.parent ?? clause).startPosition.row + 1;
  const end = Math.max(last, clause.endPosition.row + 1);

  return ctx.comments.some((c) => c.startLine >= first && c.endLine <= end);
}

export const noEmptyRescue: Rule = {
  definition: {
    id: "ruby:no-empty-rescue",
    name: "Exceptions should not be silently ignored",
    languages: LANGUAGES,
    type: "bug",
    severity: "minor",
    tags: ["error-handling", "cwe-1069", "cwe-390"],
    enabledByDefault: true,
    effortMinutes: 10,
    description: "Reports `rescue` clauses that hold neither code nor a comment.",
    rationale:
      "An empty `rescue` hides the failure: the program goes on in a state nobody checked, and the cause is lost (CWE-1069, CWE-390).",
    exceptions:
      "`rescue LoadError`, used to load a library only when it is installed, is ignored. A comment that says why the error can be ignored, or a value such as `nil`, marks it as intentional.",
    noncompliantExample: "begin\n  cache.write(key, value)\nrescue Redis::BaseError\nend",
    compliantExample:
      'begin\n  cache.write(key, value)\nrescue Redis::BaseError => e\n  logger.warn("Cache write failed: #{e.message}")\nend',
    references: [REF.cwe1069, REF.cwe390],
  },
  visit(node, ctx) {
    if (node.type !== "rescue" || !node.isNamed) {
      return;
    }

    const isOptionalLibrary = node.childForFieldName("exceptions")?.text === "LoadError";
    const isEmpty = namedChildrenOf(node.childForFieldName("body")).length === 0;

    if (isEmpty && !isOptionalLibrary && !hasComment(node, ctx)) {
      ctx.report(childrenOf(node)[0] ?? node, "Handle this exception or explain in a comment why it is ignored.");
    }
  },
};

export const noReturnInEnsure: Rule = {
  definition: {
    id: "ruby:no-return-in-ensure",
    name: "ensure should not return",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["error-handling", "cwe-584"],
    enabledByDefault: true,
    effortMinutes: 10,
    description: "Reports `return` inside an `ensure` clause.",
    rationale:
      "`ensure` runs also while an exception is on its way out. An explicit `return` there discards the exception and replaces the value of the method, so the caller sees a success that did not happen (CWE-584).",
    noncompliantExample: "def save\n  write(file)\nensure\n  file.close\n  return true\nend",
    compliantExample: "def save\n  write(file)\n  true\nensure\n  file.close\nend",
    references: [REF.rubyExceptions, REF.cwe584],
  },
  visit(node, ctx) {
    if (node.type !== "ensure" || !node.isNamed) {
      return;
    }

    walk(node, (inside) => {
      if (inside.type === "return" && inside.isNamed) {
        ctx.report(inside, "Remove this return: it discards the exception that may be propagating.");
      }

      return !isFunction(inside);
    });
  },
};

const isNaNConstant = (node: Node | null) => node !== null && constantName(unwrap(node)) === "Float::NAN";

export const noCompareNaN: Rule = {
  definition: {
    id: "ruby:no-compare-nan",
    name: "NaN should be tested with nan?",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["numbers"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports `==` and `!=` comparisons with `Float::NAN`.",
    rationale:
      "`NaN` is not equal to any number, and the Ruby documentation says that even `Float::NAN == Float::NAN` depends on the implementation: the comparison does not tell whether a value is `NaN`. `Float#nan?` does.",
    noncompliantExample: "return 0 if ratio == Float::NAN",
    compliantExample: "return 0 if ratio.nan?",
    references: [REF.rubyNaN],
  },
  visit(node, ctx) {
    const isComparison = node.type === "binary" && ["==", "!="].includes(operatorOf(node) ?? "");

    if (isComparison && ["left", "right"].some((side) => isNaNConstant(node.childForFieldName(side)))) {
      ctx.report(node, "Use nan? to test for NaN; a comparison with Float::NAN does not tell.");
    }
  },
};
