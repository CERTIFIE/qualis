import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { childrenOf, namedChildrenOf } from "../syntax.js";
import { STRING_LITERALS, unwrap } from "./expressions.js";

const INNER_FUNCTIONS = new Set(["lambda_expression", "anonymous_method_expression", "local_function_statement"]);

/** The `catch` a statement is in, without leaving its function. */
function enclosingCatch(node: Node): Node | undefined {
  for (let p = node.parent; p && !INNER_FUNCTIONS.has(p.type); p = p.parent) {
    if (p.type === "catch_clause") {
      return p;
    }
  }

  return undefined;
}

export const preserveStackOnRethrow: Rule = {
  definition: {
    id: "csharp:preserve-stack-on-rethrow",
    equivalents: { dotnet: ["CA2200"] },
    name: "Caught exceptions should be rethrown with throw;",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["error-handling"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports `throw ex;` inside a `catch (Exception ex)` block, where `ex` is the caught exception.",
    rationale:
      "Microsoft rule CA2200 explains that rethrowing the caught exception object resets its stack trace to the current method, losing the location of the original failure. `throw;` rethrows while preserving the stack details.",
    noncompliantExample:
      "try\n{\n    File.Delete(path);\n}\ncatch (IOException ex)\n{\n    log.Error(ex);\n    throw ex;\n}",
    compliantExample: "try\n{\n    File.Delete(path);\n}\ncatch (IOException ex)\n{\n    log.Error(ex);\n    throw;\n}",
    references: [REF.ca2200],
  },
  visit(node, ctx) {
    const thrown = node.type === "throw_statement" ? node.namedChildren[0] : null;

    if (thrown?.type !== "identifier") {
      return;
    }

    const declaration = namedChildrenOf(enclosingCatch(node)).find((c) => c.type === "catch_declaration");
    const declared = declaration?.childForFieldName("name")?.text;

    if (declared === thrown.text) {
      ctx.report(node, `Use "throw;" to rethrow "${declared}" without losing its stack trace.`);
    }
  },
};

const NAN_REFERENCE = /^(System\.)?(double|float|Double|Single)\.NaN$/;

export const noCompareNaN: Rule = {
  definition: {
    id: "csharp:no-compare-nan",
    equivalents: { dotnet: ["CA2242"] },
    name: "NaN should be tested with IsNaN",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["cwe-570", "cwe-571"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports `==` and `!=` comparisons with `double.NaN` or `float.NaN`.",
    rationale:
      "The `Double.NaN` documentation states that `NaN` is not equal to any value, including itself, and that `IsNaN` must be used to test for it; Microsoft rule CA2242 reports the same mistake. The comparison is always false with `==` (CWE-570) and always true with `!=` (CWE-571).",
    noncompliantExample: "if (ratio == double.NaN) { return 0; }",
    compliantExample: "if (double.IsNaN(ratio)) { return 0; }",
    references: [REF.ca2242, REF.doubleNaN, REF.cwe570, REF.cwe571],
  },
  visit(node, ctx) {
    if (node.type !== "binary_expression") {
      return;
    }

    const op = node.childForFieldName("operator")?.type;

    if (op !== "==" && op !== "!=") {
      return;
    }

    const left = node.childForFieldName("left");
    const right = node.childForFieldName("right");

    if ([left, right].some((s) => s && NAN_REFERENCE.test(unwrap(s).text))) {
      ctx.report(node, "Use double.IsNaN() / float.IsNaN(); comparisons with NaN are never true.");
    }
  },
};

export const noEmptyCatch: Rule = {
  definition: {
    id: "csharp:no-empty-catch",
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
    noncompliantExample: "try { cache.Set(key, value); }\ncatch (Exception) { }",
    compliantExample:
      'try { cache.Set(key, value); }\ncatch (CacheException ex)\n{\n    // The cache is optional.\n    logger.LogDebug(ex, "Cache write failed");\n}',
    references: [REF.cwe1069, REF.cwe390],
  },
  visit(node, ctx) {
    if (node.type !== "catch_clause") {
      return;
    }

    const body = node.childForFieldName("body");

    if (body?.namedChildren.length === 0) {
      ctx.report(childrenOf(node)[0] ?? node, "Handle this exception or explain in a comment why it is ignored.");
    }
  },
};

export const noUnsafeLockTarget: Rule = {
  definition: {
    id: "csharp:no-unsafe-lock-target",
    equivalents: { dotnet: ["CA2002"] },
    name: "Locks should use a private object",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["concurrency", "cwe-412"],
    enabledByDefault: true,
    effortMinutes: 15,
    description: "Reports `lock (this)`, `lock (typeof(...))` and locks on string literals.",
    rationale:
      "The C# `lock` statement documentation advises against locking on `this`, `Type` instances or string instances: other code can lock on the same publicly reachable object, causing deadlocks or contention. Use a dedicated private object. MITRE describes the weakness as Unrestricted Externally Accessible Lock (CWE-412).",
    noncompliantExample: "lock (this) { balance += amount; }",
    compliantExample: "private readonly object _sync = new();\nlock (_sync) { balance += amount; }",
    references: [REF.lockStatement, REF.cwe412],
  },
  visit(node, ctx) {
    if (node.type !== "lock_statement") {
      return;
    }

    const open = node.children.findIndex((c) => c?.type === "(");
    const target = open >= 0 ? node.children[open + 1] : null;

    if (!target) {
      return;
    }

    const t = unwrap(target);

    if (t.type === "this" || t.text === "this") {
      ctx.report(t, 'Do not lock on "this"; lock on a private readonly object.');
    } else if (t.type === "typeof_expression") {
      ctx.report(t, "Do not lock on a Type instance; lock on a private readonly object.");
    } else if (STRING_LITERALS.has(t.type)) {
      ctx.report(t, "Do not lock on a string; lock on a private readonly object.");
    }
  },
};
