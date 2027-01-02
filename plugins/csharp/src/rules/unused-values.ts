import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { bodyOf, childrenOf, isFunction, namedChildrenOf, sameNode, walk } from "../syntax.js";
import { define } from "./define.js";
import { simpleName } from "./expressions.js";
import { expressionOf, isPlainAssignment, sidesOf, usesName } from "./values.js";

const COLLECTIONS = new Set(["List", "Dictionary", "HashSet", "SortedSet", "SortedDictionary", "Queue", "Stack"]);

/** `new List<int>()`, `new()`, `[]`: a collection made here, which nothing else knows. */
function isNewCollection(declaration: Node, value: Node | undefined): boolean {
  const type = simpleName(declaration.childForFieldName("type"));

  switch (value?.type) {
    case "object_creation_expression":
      return COLLECTIONS.has(simpleName(value.childForFieldName("type")) ?? "") && namedArguments(value) === 0;
    case "implicit_object_creation_expression":
      return COLLECTIONS.has(type ?? "") && namedArguments(value) === 0;
    case "collection_expression":
      return COLLECTIONS.has(type ?? "");
    default:
      return false;
  }
}

const namedArguments = (creation: Node) => namedChildrenOf(creation.childForFieldName("arguments")).length;

const WRITES = new Set("Add AddRange Insert InsertRange Push Enqueue Remove RemoveAt Clear Sort Reverse".split(" "));

/** Whether a use of a collection only changes it: `list.Add(x);`, `map[key] = x;`. */
function onlyWrites(use: Node): boolean {
  const parent = use.parent;
  const holder = parent?.parent;

  if (!parent || !holder) {
    return false;
  }

  if (parent.type === "member_access_expression") {
    const isCall = holder.type === "invocation_expression" && holder.parent?.type === "expression_statement";

    return isCall && sameNode(parent.childForFieldName("expression"), use) && WRITES.has(simpleName(parent) ?? "");
  }

  const target = parent.type === "element_access_expression" ? parent : use;
  const assignment = target.parent;

  return (
    assignment !== null &&
    isPlainAssignment(assignment) &&
    sameNode(assignment.childForFieldName("left"), target) &&
    assignment.parent?.type === "expression_statement"
  );
}

/** The uses of a local variable in the block that declares it. */
function usesOf(name: Node, block: Node): Node[] {
  const uses: Node[] = [];

  walk(block, (node) => {
    const isMember =
      node.parent?.type === "member_access_expression" && sameNode(node.parent.childForFieldName("name"), node);

    if (node.type === "identifier" && node.text === name.text && !sameNode(name, node) && !isMember) {
      uses.push(node);
    }
  });

  return uses;
}

export const unreadCollection: Rule = {
  definition: define("unread-collection", {
    name: "A collection that is filled should also be read",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports lists, sets and dictionaries created in a method that get elements and are never read.",
    rationale:
      "Filling a collection nobody reads is work without an effect. Often the code that should use it is missing, or uses another collection by mistake (CWE-563).",
    noncompliantExample:
      "bool Check(string[] rows) { var errors = new List<string>(); foreach (var row in rows) { errors.Add(row); } return true; }",
    compliantExample:
      "bool Check(string[] rows) { var errors = new List<string>(); foreach (var row in rows) { errors.Add(row); } return errors.Count == 0; }",
    references: [REF.cwe563],
  }),
  visit(node, ctx) {
    if (node.type !== "local_declaration_statement" || !node.parent) {
      return;
    }

    const declaration = namedChildrenOf(node).find((c) => c.type === "variable_declaration");

    for (const declarator of namedChildrenOf(declaration).filter((c) => c.type === "variable_declarator")) {
      const name = declarator.childForFieldName("name");

      if (!declaration || !name || !isNewCollection(declaration, namedChildrenOf(declarator).at(-1))) {
        continue;
      }

      const uses = usesOf(name, node.parent);

      if (uses.length > 0 && uses.every(onlyWrites)) {
        ctx.report(name, `"${name.text}" is filled but never read.`);
      }
    }
  },
};

/** The assignment that replaces a parameter before any code reads it. */
function overwriteOf(name: string, body: Node): Node | undefined {
  const first = namedChildrenOf(body).find((statement) => usesName(statement, name));
  const e = first && expressionOf(first);
  const [target, value] = (e && isPlainAssignment(e) && sidesOf(e)) || [];

  return target?.type === "identifier" && target.text === name && value && !usesName(value, name) ? e : undefined;
}

const isOutput = (parameter: Node) =>
  childrenOf(parameter).some((c) => c.type === "modifier" && /^(out|ref)$/.test(c.text));

export const overwrittenParameter: Rule = {
  definition: define("overwritten-parameter", {
    name: "A parameter should be read before it is replaced",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports parameters that get a new value before the function reads the one it was called with.",
    rationale:
      "What the caller passed is lost, so the parameter has no effect. Either the assignment is a mistake or the parameter should not exist (CWE-563).",
    exceptions: "`out` and `ref` parameters are ignored: they give a value back to the caller.",
    noncompliantExample: 'string Greet(string name) { name = "world"; return "Hello " + name; }',
    compliantExample: 'string Greet(string name) { return "Hello " + name; }',
    references: [REF.cwe563],
  }),
  visit(node, ctx) {
    const body = isFunction(node) ? bodyOf(node) : null;

    if (body?.type !== "block") {
      return;
    }

    for (const parameter of namedChildrenOf(node.childForFieldName("parameters"))) {
      const name = parameter.childForFieldName("name")?.text;
      const overwrite = name !== undefined && !isOutput(parameter) ? overwriteOf(name, body) : undefined;

      if (overwrite) {
        ctx.report(overwrite, `The value passed for "${name}" is replaced before it is read.`);
      }
    }
  },
};
