import type { Node } from "web-tree-sitter";
import { contains, namedChildrenOf, walk } from "../syntax.js";
import { args, invocation, simpleName, unwrap } from "./expressions.js";

const isAsyncCall = (call: Node) => (invocation(call).name ?? "").endsWith("Async");

const TASK_TYPE = /^(?:global::)?(?:System\.Threading\.Tasks\.)?(?:Value)?Task(?:\s*<.+>)?\??$/;

/** Static methods of Task that return a task still running. */
const TASK_FACTORIES = new Set([
  "Run",
  "WhenAll",
  "WhenAny",
  "Delay",
  "StartNew",
  "FromResult",
  "FromException",
  "FromCanceled",
  "Yield",
]);

const TASK_CLASSES = new Set(["Task", "Factory", "ValueTask"]);
/** The expression a name chain is followed to at most: `var a = b; var b = c;`… */
const MAX_DEPTH = 4;

const FUNCTION_TYPES = new Set([
  "method_declaration",
  "constructor_declaration",
  "local_function_statement",
  "lambda_expression",
  "anonymous_method_expression",
  "accessor_declaration",
  "operator_declaration",
]);

type Declaration = { type: Node | null; initializer: Node | null };

/** The parameter `name` of a function. */
function parameterNamed(fn: Node, name: string): Declaration | undefined {
  const parameter = namedChildrenOf(fn.childForFieldName("parameters")).find(
    (p) => p.type === "parameter" && p.childForFieldName("name")?.text === name,
  );

  return parameter && { type: parameter.childForFieldName("type"), initializer: null };
}

/** The declaration of `name` in a statement or a member of a type. */
function declaredBy(statement: Node, name: string): Declaration | undefined {
  if (statement.type === "property_declaration") {
    return statement.childForFieldName("name")?.text === name
      ? { type: statement.childForFieldName("type"), initializer: null }
      : undefined;
  }

  if (statement.type !== "local_declaration_statement" && statement.type !== "field_declaration") {
    return undefined;
  }

  const declaration = namedChildrenOf(statement).find((c) => c.type === "variable_declaration");
  const declarator = namedChildrenOf(declaration).find(
    (d) => d.type === "variable_declarator" && d.childForFieldName("name")?.text === name,
  );

  return declaration && declarator
    ? { type: declaration.childForFieldName("type"), initializer: declarator.namedChildren.at(-1) ?? null }
    : undefined;
}

/** The statements of a block up to a node, or all the members of a type. */
function statementsBefore(node: Node, from: Node): Node[] {
  if (node.type === "block") {
    return namedChildrenOf(node).filter((statement) => statement.startIndex <= from.startIndex);
  }

  return node.type === "declaration_list" ? namedChildrenOf(node) : [];
}

/** The type and initializer of the parameter, local variable or field `name` visible from `from`, if declared in the file. */
export function declarationOf(name: string, from: Node): Declaration | undefined {
  for (let node = from.parent; node; node = node.parent) {
    const parameter = FUNCTION_TYPES.has(node.type) ? parameterNamed(node, name) : undefined;

    if (parameter) {
      return parameter;
    }

    for (const statement of statementsBefore(node, from)) {
      const declaration = declaredBy(statement, name);

      if (declaration) {
        return declaration;
      }
    }
  }

  return undefined;
}

/** True when a method or local function named `name`, declared in the file, returns Task, Task<T>, ValueTask or ValueTask<T>. */
function methodReturnsTask(name: string, from: Node): boolean {
  let root: Node = from;

  while (root.parent) {
    root = root.parent;
  }

  return contains(root, (n) => {
    const isMethod = n.type === "method_declaration";

    if ((!isMethod && n.type !== "local_function_statement") || n.childForFieldName("name")?.text !== name) {
      return false;
    }

    return TASK_TYPE.test(n.childForFieldName(isMethod ? "returns" : "type")?.text ?? "");
  });
}

export function callReturnsTask(call: Node): boolean {
  const { receiver, name } = invocation(call);

  if (name === undefined) {
    return false;
  }

  if (isAsyncCall(call) || (TASK_FACTORIES.has(name) && TASK_CLASSES.has(simpleName(receiver) ?? ""))) {
    return true;
  }

  // A method or local function of the file whose declared return type is a task, whatever its name.
  const own = !receiver || receiver.text === "this";

  return own && methodReturnsTask(name, call);
}

/** The variable, field or property an expression names: `x` or `this.x`. */
function variableName(node: Node): string | undefined {
  if (node.type === "identifier") {
    return node.text;
  }

  const ofThis = node.type === "member_access_expression" && node.childForFieldName("expression")?.text === "this";

  return ofThis ? simpleName(node.childForFieldName("name")) : undefined;
}

/**
 * True when the expression is a task: the call of a method named ...Async, `Task.Run`/`WhenAll`/`WhenAny`/`Delay`,
 * `Task.Factory.StartNew`, or a parameter, local or field declared as `Task`, `Task<T>`, `ValueTask` or
 * `ValueTask<T>` (or `var` initialised with a task) in the file. Without type information, other expressions are
 * not considered.
 */
function isTask(node: Node | null | undefined, depth = 0): boolean {
  if (!node || depth > MAX_DEPTH) {
    return false;
  }

  if (node.type === "parenthesized_expression") {
    return isTask(node.namedChildren[0], depth + 1);
  }

  if (node.type === "member_access_expression" && simpleName(node.childForFieldName("name")) === "CompletedTask") {
    return simpleName(node.childForFieldName("expression")) === "Task";
  }

  if (node.type === "invocation_expression") {
    return callReturnsTask(node);
  }

  const name = variableName(node);
  const declaration = name ? declarationOf(name, node) : undefined;

  if (declaration?.type && declaration.type.type !== "implicit_type") {
    return TASK_TYPE.test(declaration.type.text);
  }

  return isTask(declaration?.initializer, depth + 1);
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

/** Whether an argument of `WhenAll` is the task, or an array with it: `WhenAll(a, b)`, `WhenAll(new[] { a, b })`. */
const includesTask = (argument: Node, name: string) =>
  (argument.type === "identifier" && argument.text === name) ||
  (argument.type.endsWith("array_creation_expression") &&
    argument.descendantsOfType("identifier").some((i) => i?.text === name));

/** True when `awaited` is the task itself, or `Task.WhenAll(…)` with the task among its arguments. */
function awaitsTask(awaited: Node | null | undefined, name: string): boolean {
  switch (awaited?.type) {
    case "parenthesized_expression":
      return awaitsTask(awaited.namedChildren[0], name);
    case "identifier":
      return awaited.text === name;
    case "invocation_expression": {
      const { receiver, name: method } = invocation(awaited);

      if (method === "ConfigureAwait") {
        return awaitsTask(receiver, name);
      }

      const isWhenAll = method === "WhenAll" && simpleName(receiver) === "Task";

      return isWhenAll && args(awaited).some((a) => includesTask(unwrap(a), name));
    }
    default:
      return false;
  }
}

/** The nodes around a node, up to the function it is in; null outside functions. */
function enclosingFunction(node: Node): { body: Node; ancestors: Set<number> } | null {
  const ancestors = new Set<number>();

  for (let n = node.parent; n; n = n.parent) {
    if (FUNCTION_TYPES.has(n.type)) {
      return { body: n, ancestors };
    }

    ancestors.add(n.id);
  }

  return null;
}

/**
 * Whether an `await` runs on every path to what its block does next: climbs to the statement whose block is among
 * `ancestors` (those of the use), through unconditional nodes only.
 */
function runsBefore(awaiting: Node, body: Node, ancestors: ReadonlySet<number>): boolean {
  for (let p = awaiting.parent; p && p.id !== body.id; p = p.parent) {
    if (CONDITIONAL.has(p.type) && !ancestors.has(p.id)) {
      return false;
    }

    if (p.parent?.type === "block" && ancestors.has(p.parent.id)) {
      return true;
    }
  }

  return false;
}

/**
 * True when the task variable was awaited before its use on every path: an `await` of the variable (or of
 * `Task.WhenAll` with it) in a statement of an enclosing block, before the use and not inside a condition, loop,
 * lambda or try. A must-analysis on the syntax tree: an await in one branch only does not count.
 */
function awaitedBefore(task: Node): boolean {
  const enclosing = task.type === "identifier" ? enclosingFunction(task) : null;

  if (!enclosing) {
    return false;
  }

  const { body, ancestors } = enclosing;
  let found = false;

  walk(body, (n) => {
    if (found || n.startIndex >= task.startIndex) {
      return false;
    }

    found =
      n.type === "await_expression" &&
      n.endIndex <= task.startIndex &&
      awaitsTask(n.namedChildren[0], task.text) &&
      runsBefore(n, body, ancestors);

    return !found;
  });

  return found;
}

/** Whether waiting for an expression blocks: it is a task, not awaited before on every path. */
export const blocks = (task: Node | null | undefined): boolean => !!task && isTask(task) && !awaitedBefore(task);
