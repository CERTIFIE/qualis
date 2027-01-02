import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { childrenOf, FUNCTION_TYPES, namedChildrenOf } from "../syntax.js";
import { hasModifier } from "./async.js";
import { define } from "./define.js";
import { invocation, unwrap } from "./expressions.js";
import { callReturnsTask } from "./tasks.js";
import { expressionOf } from "./values.js";

function enclosingFunction(node: Node): Node | undefined {
  for (let p = node.parent; p; p = p.parent) {
    if (FUNCTION_TYPES.has(p.type)) {
      return p;
    }
  }

  return undefined;
}

const isAsync = (fn: Node | undefined) => fn !== undefined && hasModifier(fn, "async");

/** Tasks that are already over when they are made. */
const COMPLETED = new Set(["FromResult", "FromException", "FromCanceled", "Delay"]);

const startsTask = (node: Node) =>
  node.type === "invocation_expression" && callReturnsTask(node) && !COMPLETED.has(invocation(node).name ?? "");

export const forgottenTask: Rule = {
  definition: define("forgotten-task", {
    name: "A task should be awaited, returned or kept",
    type: "bug",
    severity: "major",
    tags: ["async"],
    effortMinutes: 10,
    description:
      "Reports calls that start a task and ignore it, in methods that are not `async`. In `async` methods the compiler gives warning CS4014.",
    rationale:
      "The method goes on before the work is done, and an exception of the task is lost (CWE-755). Await the task, return it, or write `_ =` to say that nobody has to wait for it.",
    noncompliantExample: "void Save() { repository.SaveAsync(); }",
    compliantExample: "Task Save() { return repository.SaveAsync(); }",
    references: [REF.asyncBestPractices, REF.cwe755],
  }),
  visit(node, ctx) {
    const call = expressionOf(node);

    if (call && startsTask(call) && !isAsync(enclosingFunction(node))) {
      ctx.report(call, "Await or return this task; its errors are lost and nothing waits for its end.");
    }
  },
};

/** Whether a statement keeps a resource open until the end of its block. */
const isUsingDeclaration = (statement: Node) =>
  statement.type === "local_declaration_statement" && childrenOf(statement).some((c) => c.type === "using");

/** Whether leaving a statement closes something: it is inside a `using`, or after a `using` declaration. */
function closesResource(statement: Node, fn: Node): boolean {
  for (let node: Node = statement; node.parent && node.id !== fn.id; node = node.parent) {
    const before = namedChildrenOf(node.parent).filter((sibling) => sibling.startIndex < node.startIndex);

    if (node.parent.type === "using_statement" || (node.parent.type === "block" && before.some(isUsingDeclaration))) {
      return true;
    }
  }

  return false;
}

export const taskOutlivesUsing: Rule = {
  definition: define("task-outlives-using", {
    name: "A task should end before the resources it uses are closed",
    type: "bug",
    severity: "critical",
    tags: ["async"],
    effortMinutes: 10,
    description: "Reports tasks returned without `await` from inside a `using`.",
    rationale:
      "Returning the task leaves the `using` at once, so the connection or the stream is closed while the work still needs it. With `async` and `await` the resource stays open until the end (CWE-672).",
    noncompliantExample: "Task<string> Read() { using var reader = Open(); return reader.ReadToEndAsync(); }",
    compliantExample: "async Task<string> Read() { using var reader = Open(); return await reader.ReadToEndAsync(); }",
    references: [REF.asyncBestPractices, REF.cwe672],
  }),
  visit(node, ctx) {
    const [returned] = node.type === "return_statement" ? namedChildrenOf(node) : [];
    const fn = returned && enclosingFunction(node);

    if (fn && !isAsync(fn) && startsTask(unwrap(returned)) && closesResource(node, fn)) {
      ctx.report(returned, "Await this task: the using closes its resource before the task ends.");
    }
  },
};
