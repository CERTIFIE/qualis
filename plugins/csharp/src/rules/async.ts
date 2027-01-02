import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { childrenOf, namedChildrenOf } from "../syntax.js";
import { args, invocation, simpleName } from "./expressions.js";
import { blocks } from "./tasks.js";

export const hasModifier = (node: Node, modifier: string) =>
  childrenOf(node).some((c) => c.type === "modifier" && c.text === modifier);

function isEventHandler(node: Node): boolean {
  const parameters = namedChildrenOf(node.childForFieldName("parameters")).filter((c) => c.type === "parameter");
  const [, second] = parameters;

  return parameters.length === 2 && /EventArgs(<.*>)?$/.test(second?.childForFieldName("type")?.text ?? "");
}

export const noAsyncVoid: Rule = {
  definition: {
    id: "csharp:no-async-void",
    equivalents: { dotnet: ["VSTHRD100"] },
    name: "Async methods should return Task",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["async"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports `async void` methods and local functions, except event handlers (two parameters, the second an `EventArgs`).",
    rationale:
      "Microsoft's async best-practices guide asks to avoid `async void`: exceptions thrown by such methods cannot be caught by the caller and are raised on the synchronization context, usually crashing the process, and callers cannot await completion. `async void` is meant only for event handlers.",
    noncompliantExample: "public async void SaveAsync() { await repository.SaveAsync(); }",
    compliantExample: "public async Task SaveAsync() { await repository.SaveAsync(); }",
    references: [REF.asyncBestPractices],
  },
  visit(node, ctx) {
    if (node.type !== "method_declaration" && node.type !== "local_function_statement") {
      return;
    }

    const returns = node.childForFieldName(node.type === "method_declaration" ? "returns" : "type");

    const name = node.childForFieldName("name");

    if (name && returns?.text === "void" && hasModifier(node, "async") && !isEventHandler(node)) {
      ctx.report(name, "Return Task instead of void from this async method.");
    }
  },
};

/** Static members of Task that block on several tasks at once, with those to await instead. */
const TASK_BLOCKERS = new Map([
  ["WaitAll", "WhenAll"],
  ["WaitAny", "WhenAny"],
]);

/** What to say about a call that blocks on a task. */
function blockingCall(call: Node): string | undefined {
  const { receiver, name = "" } = invocation(call);
  const awaitable = TASK_BLOCKERS.get(name);

  if (name === "Wait" && blocks(receiver)) {
    return "Do not block on an asynchronous call with .Wait(); await it.";
  }

  if (awaitable && simpleName(receiver) === "Task") {
    return `Do not block on tasks with Task.${name}(); await Task.${awaitable}(…) instead.`;
  }

  if (name !== "GetResult" || args(call).length > 0 || receiver?.type !== "invocation_expression") {
    return undefined;
  }

  const awaiter = invocation(receiver);

  return awaiter.name === "GetAwaiter" && blocks(awaiter.receiver)
    ? "Do not block on an asynchronous call with .GetAwaiter().GetResult(); await it."
    : undefined;
}

export const noBlockingAsync: Rule = {
  definition: {
    id: "csharp:no-blocking-async",
    equivalents: { dotnet: ["VSTHRD002"] },
    name: "Asynchronous calls should be awaited, not blocked on",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["async"],
    enabledByDefault: true,
    effortMinutes: 15,
    description:
      "Reports `.Result`, `.Wait()` and `.GetAwaiter().GetResult()` applied to a task, and `Task.WaitAll()` / `Task.WaitAny()`. A task is the call of a method whose name ends with `Async` or that the file declares as returning a task, `Task.Run`, `Task.WhenAll`, `Task.FromResult` and similar, or a parameter, local variable (also `var`), field or property (also through `this.`) declared as `Task`, `Task<T>`, `ValueTask` or `ValueTask<T>` in the file. A task awaited before the use on every path (for example with `await Task.WhenAll(a, b)` in the same block) is not reported; an await in one branch only does not count.",
    rationale:
      'Microsoft\'s async best-practices guide ("async all the way") explains that blocking on a task with `Task.Wait` or `Task.Result` can deadlock when a synchronization context is present and wraps exceptions in `AggregateException`. Use `await` instead.',
    exceptions:
      "Without type information, tasks returned by methods not named ...Async and declared outside the file are not recognised; the Roslyn rule pack (VSTHRD002 and similar analyzers) sees every task.",
    noncompliantExample:
      "var user = repository.FindAsync(id).Result;\n\nvoid Save(Task<int> pending)\n{\n    var id = pending.GetAwaiter().GetResult();\n}",
    compliantExample: "var user = await repository.FindAsync(id);",
    references: [REF.asyncBestPractices],
  },
  visit(node, ctx) {
    if (node.type === "invocation_expression") {
      const message = blockingCall(node);

      if (message) {
        ctx.report(node, message);
      }
    } else if (
      node.type === "member_access_expression" &&
      simpleName(node.childForFieldName("name")) === "Result" &&
      blocks(node.childForFieldName("expression"))
    ) {
      ctx.report(node, "Do not block on an asynchronous call with .Result; await it.");
    }
  },
};
