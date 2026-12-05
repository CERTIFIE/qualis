// Reliability rules about async code: async void and blocking waits on tasks.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import { LANGUAGES } from "./context.js";
import type { Rule } from "./context.js";
import { simpleName, invocation, args } from "./helpers.js";
import { TASK_BLOCKERS, isTask, awaitedBefore } from "./tasks.js";

const hasModifier = (node: Node, modifier: string) => node.children.some((c) => c?.type === "modifier" && c.text === modifier);

function isEventHandler(node: Node): boolean {
  const params = node.childForFieldName("parameters")?.namedChildren.filter((c) => c?.type === "parameter") ?? [];

  return params.length === 2 && /EventArgs(<.*>)?$/.test(params[1]!.childForFieldName("type")?.text ?? "");
}

export const noAsyncVoid: Rule = {
  definition: {
    id: "csharp:no-async-void",
    name: "Async methods should return Task",
    languages: LANGUAGES,
    type: "bug",
    severity: "major",
    tags: ["async"],
    enabledByDefault: true,
    effortMinutes: 10,
    description: "Reports `async void` methods and local functions, except event handlers (two parameters, the second an `EventArgs`).",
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

    if (returns?.text === "void" && hasModifier(node, "async") && !isEventHandler(node)) {
      ctx.report(node.childForFieldName("name")!, "Return Task instead of void from this async method.");
    }
  },
};

const blocks = (task: Node | null | undefined): boolean => !!task && isTask(task) && !awaitedBefore(task);

export const noBlockingAsync: Rule = {
  definition: {
    id: "csharp:no-blocking-async",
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
      "Microsoft's async best-practices guide (\"async all the way\") explains that blocking on a task with `Task.Wait` or `Task.Result` can deadlock when a synchronization context is present and wraps exceptions in `AggregateException`. Use `await` instead.",
    exceptions: "Without type information, tasks returned by methods not named ...Async and declared outside the file are not recognised; the Roslyn rule pack (VSTHRD002 and similar analyzers) sees every task.",
    noncompliantExample: "var user = repository.FindAsync(id).Result;\n\nvoid Save(Task<int> pending)\n{\n    var id = pending.GetAwaiter().GetResult();\n}",
    compliantExample: "var user = await repository.FindAsync(id);",
    references: [REF.asyncBestPractices],
  },
  visit(node, ctx) {
    if (node.type === "member_access_expression" && simpleName(node.childForFieldName("name")) === "Result" && blocks(node.childForFieldName("expression"))) {
      ctx.report(node, "Do not block on an asynchronous call with .Result; await it.");
    } else if (node.type === "invocation_expression") {
      const { receiver, name } = invocation(node);

      if (name === "Wait" && blocks(receiver)) {
        ctx.report(node, "Do not block on an asynchronous call with .Wait(); await it.");
      } else if (name && TASK_BLOCKERS.has(name) && simpleName(receiver) === "Task") {
        ctx.report(node, `Do not block on tasks with Task.${name}(); await Task.${name === "WaitAll" ? "WhenAll" : "WhenAny"}(…) instead.`);
      } else if (name === "GetResult" && args(node).length === 0 && receiver?.type === "invocation_expression") {
        const inner = invocation(receiver);

        if (inner.name === "GetAwaiter" && blocks(inner.receiver)) {
          ctx.report(node, "Do not block on an asynchronous call with .GetAwaiter().GetResult(); await it.");
        }
      }
    }
  },
};
