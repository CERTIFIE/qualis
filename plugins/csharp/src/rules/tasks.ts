// Helpers of the async rules: which expressions are tasks and whether they are awaited.
import type { Node } from "web-tree-sitter";
import { walk } from "../syntax.js";
import { simpleName, invocation, args, unwrap } from "./helpers.js";

const isAsyncCall = (node: Node | null | undefined): boolean => {
  if (!node || node.type !== "invocation_expression") {
    return false;
  }

  return /Async$/.test(invocation(node).name ?? "");
};

const TASK_TYPE = /^(?:global::)?(?:System\.Threading\.Tasks\.)?(?:Value)?Task(?:\s*<.+>)?\??$/;

/** Static methods of Task that return a task still running. */
const TASK_FACTORIES = new Set(["Run", "WhenAll", "WhenAny", "Delay", "StartNew", "FromResult", "FromException", "FromCanceled", "Yield"]);

/** Static members of Task that block on several tasks at once. */
export const TASK_BLOCKERS = new Set(["WaitAll", "WaitAny"]);

const FUNCTION_TYPES = new Set(["method_declaration", "constructor_declaration", "local_function_statement", "lambda_expression", "anonymous_method_expression", "accessor_declaration", "operator_declaration"]);

/** The type and initializer of the parameter, local variable or field `name` visible from `from`, if declared in the file. */
function declarationOf(name: string, from: Node): { type: Node | null; initializer: Node | null } | undefined {
  for (let node: Node | null = from.parent; node; node = node.parent) {
    if (FUNCTION_TYPES.has(node.type)) {
      const parameters = node.childForFieldName("parameters");

      for (const p of parameters?.namedChildren ?? []) {
        if (p?.type === "parameter" && p.childForFieldName("name")?.text === name) {
          return { type: p.childForFieldName("type"), initializer: null };
        }
      }
    }

    const statements = node.type === "block" ? node.namedChildren : node.type === "declaration_list" ? node.namedChildren : [];

    for (const statement of statements) {
      if (!statement || (node.type === "block" && statement.startIndex > from.startIndex)) {
        continue;
      }

      const declaration =
        statement.type === "local_declaration_statement" || statement.type === "field_declaration"
          ? statement.namedChildren.find((c) => c?.type === "variable_declaration")
          : undefined;

      if (statement.type === "property_declaration" && statement.childForFieldName("name")?.text === name) {
        return { type: statement.childForFieldName("type"), initializer: null };
      }

      if (!declaration) {
        continue;
      }

      for (const declarator of declaration.namedChildren) {
        if (declarator?.type !== "variable_declarator" || declarator.childForFieldName("name")?.text !== name) {
          continue;
        }

        const value = declarator.namedChildren.filter((c) => c && c !== declarator.childForFieldName("name")).at(-1) ?? null;

        return { type: declaration.childForFieldName("type"), initializer: value?.type === "equals_value_clause" ? value.namedChildren[0] ?? null : value };
      }
    }
  }

  return undefined;
}

/**
 * True when the expression is a task: the call of a method named ...Async, `Task.Run`/`WhenAll`/`WhenAny`/`Delay`,
 * `Task.Factory.StartNew`, or a parameter, local or field declared as `Task`, `Task<T>`, `ValueTask` or
 * `ValueTask<T>` (or `var` initialised with a task) in the file. Without type information, other expressions are
 * not considered.
 */
export function isTask(node: Node | null | undefined, depth = 0): boolean {
  if (!node || depth > 4) {
    return false;
  }

  if (node.type === "parenthesized_expression") {
    return isTask(node.namedChildren[0], depth + 1);
  }

  if (node.type === "member_access_expression" && simpleName(node.childForFieldName("name")) === "CompletedTask") {
    return simpleName(node.childForFieldName("expression")) === "Task";
  }

  if (node.type === "invocation_expression") {
    if (isAsyncCall(node)) {
      return true;
    }

    const { receiver, name } = invocation(node);

    if (name !== undefined && TASK_FACTORIES.has(name) && ["Task", "Factory", "ValueTask"].includes(simpleName(receiver) ?? "")) {
      return true;
    }

    // A method or local function of the file whose declared return type is a task, whatever its name.
    const own = !receiver || receiver.text === "this";

    return own && name !== undefined && methodReturnsTask(name, node);
  }

  let name: string | undefined;

  if (node.type === "identifier") {
    name = node.text;
  } else if (node.type === "member_access_expression" && node.childForFieldName("expression")?.text === "this") {
    name = simpleName(node.childForFieldName("name"));
  }

  if (!name) {
    return false;
  }

  const declaration = declarationOf(name, node);

  if (!declaration) {
    return false;
  }

  if (declaration.type && declaration.type.type !== "implicit_type") {
    return TASK_TYPE.test(declaration.type.text);
  }

  return isTask(declaration.initializer, depth + 1);
}

/** True when a method or local function named `name`, declared in the file, returns Task, Task<T>, ValueTask or ValueTask<T>. */
function methodReturnsTask(name: string, from: Node): boolean {
  let root: Node = from;

  while (root.parent) {
    root = root.parent;
  }

  let found = false;

  walk(root, (n) => {
    if (found) {
      return false;
    }

    if ((n.type === "method_declaration" || n.type === "local_function_statement") && n.childForFieldName("name")?.text === name) {
      const returns = n.childForFieldName(n.type === "method_declaration" ? "returns" : "type");

      if (returns && TASK_TYPE.test(returns.text)) {
        found = true;
      }
    }

    return !found;
  });

  return found;
}

/** Nodes an `await` may sit in without running on every path to what follows. */
const CONDITIONAL = new Set([
  "if_statement",
  "switch_statement",
  "switch_section",
  "switch_expression",
  "while_statement",
  "for_statement",
  "foreach_statement",
  "do_statement",
  "conditional_expression",
  "conditional_access_expression",
  "lambda_expression",
  "anonymous_method_expression",
  "local_function_statement",
  "try_statement",
  "catch_clause",
]);

/** True when `awaited` is the task itself, or `Task.WhenAll(…)` with the task among its arguments. */
function awaitsTask(awaited: Node | null | undefined, name: string): boolean {
  if (!awaited) {
    return false;
  }

  if (awaited.type === "parenthesized_expression") {
    return awaitsTask(awaited.namedChildren[0], name);
  }

  if (awaited.type === "identifier") {
    return awaited.text === name;
  }

  if (awaited.type === "invocation_expression") {
    const { receiver, name: method } = invocation(awaited);

    if (method === "ConfigureAwait") {
      return awaitsTask(receiver, name);
    }

    if (method !== "WhenAll" || simpleName(receiver) !== "Task") {
      return false;
    }

    const direct = args(awaited).map(unwrap);

    // WhenAll(a, b) or WhenAll(new[] { a, b })
    return direct.some((a) => (a.type === "identifier" && a.text === name) || (a.type.endsWith("array_creation_expression") && a.descendantsOfType("identifier").some((i) => i?.text === name)));
  }

  return false;
}

/**
 * True when the task variable was awaited before its use on every path: an `await` of the variable (or of
 * `Task.WhenAll` with it) in a statement of an enclosing block, before the use and not inside a condition, loop,
 * lambda or try. A must-analysis on the syntax tree: an await in one branch only does not count.
 */
export function awaitedBefore(task: Node): boolean {
  if (task.type !== "identifier") {
    return false;
  }

  let body: Node | null = task.parent;

  while (body && !FUNCTION_TYPES.has(body.type)) {
    body = body.parent;
  }

  if (!body) {
    return false;
  }

  const ancestors = new Set<number>();

  for (let n: Node | null = task.parent; n && n !== body; n = n.parent) {
    ancestors.add(n.id);
  }

  let found = false;

  walk(body, (n) => {
    if (found || n.startIndex >= task.startIndex) {
      return false;
    }

    if (n.type === "await_expression" && n.endIndex <= task.startIndex && awaitsTask(n.namedChildren[0], task.text)) {
      // Climb to the statement whose block also holds the use, through unconditional nodes only.
      for (let p: Node | null = n.parent; p && p !== body; p = p.parent) {
        if (CONDITIONAL.has(p.type) && !ancestors.has(p.id)) {
          break;
        }

        if (p.parent && p.parent.type === "block" && ancestors.has(p.parent.id)) {
          found = true;
          break;
        }
      }
    }

    return !found;
  });

  return found;
}
