// Code of C# that nothing uses, or that does nothing.
import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { bodyOf, childrenOf, contains, namedChildrenOf, nameNode, walk } from "../syntax.js";
import { hasModifier } from "./async.js";
import { define } from "./define.js";
import { invocation } from "./expressions.js";
import { usesName } from "./values.js";

const TYPES = new Set(["class_declaration", "struct_declaration", "record_declaration"]);
const ACCESS = ["public", "protected", "internal"];

const typeAround = (node: Node): Node | undefined => {
  let parent = node.parent;

  while (parent && !TYPES.has(parent.type)) {
    parent = parent.parent;
  }

  return parent ?? undefined;
};

/** Whether only the class of a method can call it, and all its code is in this file. */
function isPrivate(method: Node): boolean {
  const type = typeAround(method);
  const isExplicit = childrenOf(method).some((child) => child.type === "explicit_interface_specifier");
  const hasAttribute = childrenOf(method).some((child) => child.type === "attribute_list");

  return (
    method.type === "method_declaration" &&
    type !== undefined &&
    !isExplicit &&
    !hasAttribute &&
    !hasModifier(type, "partial") &&
    !hasModifier(method, "partial") &&
    ![...ACCESS, "override"].some((modifier) => hasModifier(method, modifier))
  );
}

/** The identifiers that name a method in its class, outside the method itself. */
function usesOf(method: Node, name: string): Node[] {
  const uses: Node[] = [];
  const type = typeAround(method);

  if (type) {
    walk(type, (node) => {
      if (node.type === "identifier" && node.text === name && node.id !== nameNode(method).id) {
        uses.push(node);
      }

      return node.id !== method.id;
    });
  }

  return uses;
}

/** The names Unity calls by themselves, and the one that starts the program. */
const CALLED_FROM_OUTSIDE =
  /^(Main|Awake|Start|Update|FixedUpdate|LateUpdate|Reset|On[A-Z]\w*|ShouldSerialize\w+|Reset[A-Z]\w*)$/;

export const unusedPrivateMethod: Rule = {
  definition: define("unused-private-method", {
    name: "Private methods that nothing calls should be removed",
    type: "code-smell",
    severity: "major",
    tags: ["unused"],
    effortMinutes: 5,
    description: "Reports private methods whose name is not used anywhere else in their class.",
    rationale:
      "Nobody outside the class can call it, so it never runs: it only has to be read, and corrected with the rest. Sometimes the call was forgotten.",
    exceptions:
      "Partial classes, methods with an attribute, and the names that a framework calls by itself (`Main`, `OnEnable`, `Update`) are ignored.",
    noncompliantExample: "class Order\n{\n    private void Recount() { total = 0; }\n}",
    compliantExample:
      "class Order\n{\n    public void Clear() { Recount(); }\n\n    private void Recount() { total = 0; }\n}",
    equivalents: { dotnet: ["IDE0051"] },
    references: [REF.ide0051, REF.cwe561],
  }),
  visit(node, ctx) {
    if (!isPrivate(node)) {
      return;
    }

    const name = nameNode(node);

    if (!CALLED_FROM_OUTSIDE.test(name.text) && usesOf(node, name.text).length === 0) {
      ctx.report(name, `Nothing calls "${name.text}"; remove it.`);
    }
  },
};

const FORMS = new Set(["method_declaration", "local_function_statement"]);

/** Whether the parameters of a method can change: only its own file calls it, and nothing passes it as a value. */
function hasFreeParameters(method: Node): boolean {
  if (!FORMS.has(method.type) || (method.type === "method_declaration" && !isPrivate(method))) {
    return false;
  }

  const name = nameNode(method).text;

  return usesOf(method, name).every((use) => {
    const call = use.parent?.type === "invocation_expression" ? use.parent : use.parent?.parent;

    return call?.type === "invocation_expression" && invocation(call).name === name;
  });
}

export const unusedParameter: Rule = {
  definition: define("unused-parameter", {
    name: "Parameters that a method does not use should be removed",
    type: "code-smell",
    severity: "major",
    tags: ["unused"],
    effortMinutes: 5,
    description: "Reports the parameters that a private method or a local function never reads.",
    rationale:
      "Who calls the method has to find a value that changes nothing, and who reads it looks for its effect. Sometimes the method should have used it.",
    exceptions:
      "Methods that others can call or override, methods passed as a value, and names that start with `_` are ignored.",
    noncompliantExample:
      "class Order\n{\n    public int Total() => Sum(lines, 3);\n\n    private int Sum(List<Line> lines, int digits) { return lines.Sum(line => line.Price); }\n}",
    compliantExample:
      "class Order\n{\n    public int Total() => Sum(lines);\n\n    private int Sum(List<Line> lines) { return lines.Sum(line => line.Price); }\n}",
    equivalents: { dotnet: ["IDE0060", "CA1801"] },
    references: [REF.ide0060, REF.cwe1164],
  }),
  visit(node, ctx) {
    const body = bodyOf(node);

    if (!body || contains(body, (n) => n.type === "throw_expression") || !hasFreeParameters(node)) {
      return;
    }

    for (const parameter of namedChildrenOf(node.childForFieldName("parameters"))) {
      const name = parameter.childForFieldName("name");

      if (name && !name.text.startsWith("_") && !usesName(body, name.text)) {
        ctx.report(name, `"${name.text}" is never used; remove it, or use it.`);
      }
    }
  },
};

export const emptyMethod: Rule = {
  definition: define("empty-method", {
    name: "An empty method should say why it is empty",
    type: "code-smell",
    severity: "major",
    effortMinutes: 5,
    description: "Reports methods and local functions whose body is empty and has no comment.",
    rationale:
      "Who reads it cannot tell a method that must do nothing from one that was never written. A comment says which one it is.",
    exceptions: "Virtual methods, overrides and methods with an attribute are ignored.",
    noncompliantExample: "class Job\n{\n    public void Stop()\n    {\n    }\n}",
    compliantExample:
      "class Job\n{\n    public void Stop()\n    {\n        // Nothing to stop: the work ends by itself.\n    }\n}",
    references: [REF.cwe1071],
  }),
  visit(node, ctx) {
    const body = FORMS.has(node.type) ? bodyOf(node) : null;
    const hasAttribute = childrenOf(node).some((child) => child.type === "attribute_list");

    if (body?.type !== "block" || namedChildrenOf(body).length > 0 || hasAttribute) {
      return;
    }

    if (!["virtual", "override", "partial"].some((modifier) => hasModifier(node, modifier))) {
      ctx.report(nameNode(node), "This method does nothing; write it, remove it, or say why in a comment.");
    }
  },
};

export const consoleOutput: Rule = {
  definition: define("console-output", {
    name: "Output for the console should not stay in the code",
    type: "code-smell",
    severity: "minor",
    enabledByDefault: false,
    effortMinutes: 5,
    description: "Reports `Console.Write` and `Console.WriteLine`.",
    rationale:
      "They are often left from a search for a bug: nobody reads them on a server, and they can write private data. `ILogger` has levels, and can be turned off.",
    noncompliantExample: 'class Order\n{\n    void Pay() { Console.WriteLine("paid"); }\n}',
    compliantExample: 'class Order\n{\n    void Pay() { logger.LogInformation("paid"); }\n}',
    references: [REF.dotnetLogging, REF.cwe489],
  }),
  visit(node, ctx) {
    if (node.type !== "invocation_expression") {
      return;
    }

    const { receiver, name = "" } = invocation(node);

    if (/^(Write|WriteLine)$/.test(name) && /^(System\.)?Console(\.Out)?$/.test(receiver?.text ?? "")) {
      ctx.report(node, "Use a logger, or remove this line.");
    }
  },
};
