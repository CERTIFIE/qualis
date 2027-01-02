// The shape of the code: long or deep methods, copies, conditions that say less than they seem to.
import type { Node } from "web-tree-sitter";
import { Maintainability, MAINTAINABILITY_RULES } from "@qualis/plugin-api";
import type { Rule, RuleContext } from "../rule.js";
import { bodyOf, isElseIf, namedChildrenOf, nameNode, walk } from "../syntax.js";
import { hasModifier } from "./async.js";
import { define } from "./define.js";
import { literalText, unwrap } from "./expressions.js";
import { codeOf } from "./values.js";

/** A method of 102 lines. */
const LONG = [
  "class Report",
  "{",
  "    void Print(Order order)",
  "    {",
  ...Array.from({ length: 100 }, (_, i) => `        Write(order.Line${i});`),
  "    }",
  "}",
];

export const functionTooLong: Rule = {
  definition: define("function-too-long", {
    ...MAINTAINABILITY_RULES["function-too-long"],
    noncompliantExample: LONG.join("\n"),
    compliantExample:
      "class Report\n{\n    void Print(Order order)\n    {\n        PrintHeader(order);\n        order.Lines.ForEach(PrintLine);\n    }\n}",
  }),
  check(ctx) {
    for (const { fn, message } of Maintainability.longFunctions(ctx.functions, Number(ctx.params["max"] ?? 100))) {
      ctx.report(nameNode(fn.node), message);
    }
  },
};

export const nestingTooDeep: Rule = {
  definition: define("nesting-too-deep", {
    ...MAINTAINABILITY_RULES["nesting-too-deep"],
    noncompliantExample:
      "class Payments\n{\n    void Pay(List<Order> orders)\n    {\n        foreach (var order in orders)\n        {\n            if (order.Open)\n            {\n                foreach (var line in order.Lines)\n                {\n                    if (line.Due)\n                    {\n                        while (line.Rest > 0) line.Rest -= Take(line);\n                    }\n                }\n            }\n        }\n    }\n}",
    compliantExample:
      "class Payments\n{\n    void Pay(List<Order> orders)\n    {\n        foreach (var order in orders.Where(o => o.Open))\n        {\n            PayLines(order.Lines.Where(line => line.Due));\n        }\n    }\n}",
  }),
  check(ctx) {
    for (const { fn, message } of Maintainability.deepFunctions(ctx.functions, Number(ctx.params["max"] ?? 4))) {
      ctx.report(nameNode(fn.node), message);
    }
  },
};

export const nestedConditional: Rule = {
  definition: define("nested-conditional", {
    ...MAINTAINABILITY_RULES["nested-conditional"],
    noncompliantExample:
      'class Price\n{\n    string Name(int value) => value > 100 ? "high" : value > 10 ? "medium" : "low";\n}',
    compliantExample:
      'class Price\n{\n    string Name(int value) => value switch { > 100 => "high", > 10 => "medium", _ => "low" };\n}',
  }),
  visit(node, ctx) {
    let parent = node.parent;

    while (parent?.type === "parenthesized_expression") {
      parent = parent.parent;
    }

    if (node.type === "conditional_expression" && parent?.type === "conditional_expression") {
      ctx.report(node, "This ?: is inside another one; use an if, or a switch expression.");
    }
  },
};

export const duplicateFunction: Rule = {
  definition: define("duplicate-function", {
    ...MAINTAINABILITY_RULES["duplicate-function"],
    noncompliantExample:
      "class Order\n{\n    decimal Price(decimal rate)\n    {\n        var tax = net * rate;\n        return net + tax;\n    }\n\n    decimal Total(decimal rate)\n    {\n        var tax = net * rate;\n        return net + tax;\n    }\n}",
    compliantExample:
      "class Order\n{\n    decimal Price(decimal rate)\n    {\n        var tax = net * rate;\n        return net + tax;\n    }\n\n    decimal Total(decimal rate) => Price(rate) + shipping;\n}",
  }),
  check(ctx) {
    // The same names mean the same only in the same class.
    const keyOf = ({ node }: RuleContext["functions"][number]) =>
      [node.parent?.id ?? "", node.childForFieldName("parameters"), bodyOf(node)]
        .map((part) => (part !== null && typeof part === "object" ? codeOf(part) : part))
        .join("\n");

    for (const { fn, message } of Maintainability.sameFunctions(ctx.functions, keyOf)) {
      ctx.report(nameNode(fn.node), message);
    }
  },
};

/** The only statement of a branch; a comment beside it counts as another one, because it explains it. */
function onlyStatement(branch: Node | null | undefined): Node | undefined {
  const [first, ...others] = branch?.type === "block" ? namedChildrenOf(branch) : [branch];

  return others.length === 0 && first ? first : undefined;
}

const isPlainIf = (node: Node | undefined): node is Node =>
  node?.type === "if_statement" && node.childForFieldName("alternative") === null;

export const mergeableIf: Rule = {
  definition: define("mergeable-if", {
    ...MAINTAINABILITY_RULES["mergeable-if"],
    noncompliantExample:
      "class Door\n{\n    void Open(User user)\n    {\n        if (user.Active)\n        {\n            if (user.HasKey)\n            {\n                Unlock();\n            }\n        }\n    }\n}",
    compliantExample:
      "class Door\n{\n    void Open(User user)\n    {\n        if (user.Active && user.HasKey)\n        {\n            Unlock();\n        }\n    }\n}",
  }),
  visit(node, ctx) {
    const inner = isPlainIf(node) ? onlyStatement(node.childForFieldName("consequence")) : undefined;

    if (isPlainIf(inner)) {
      ctx.report(inner.children[0] ?? inner, "Merge this if with the one around it, with &&.");
    }
  },
};

/** `true` or `false`, when an expression is one of them. */
function booleanOf(node: Node | null | undefined): boolean | undefined {
  const value = node && unwrap(node);

  return value?.type === "boolean_literal" ? value.text === "true" : undefined;
}

/** What a branch returns, when it only returns `true` or `false`. */
function returned(branch: Node | null | undefined): boolean | undefined {
  const statement = onlyStatement(branch);

  return statement?.type === "return_statement" ? booleanOf(namedChildrenOf(statement)[0]) : undefined;
}

/** What an `if` or a `?:` gives in its two cases. */
function casesOf(node: Node): (boolean | undefined)[] {
  const consequence = node.childForFieldName("consequence");
  const alternative = node.childForFieldName("alternative");

  if (node.type === "conditional_expression") {
    return [booleanOf(consequence), booleanOf(alternative)];
  }

  if (node.type !== "if_statement" || isElseIf(node)) {
    return [];
  }

  // The last of a list of checks that leave early reads better like the others.
  if (!alternative && node.previousNamedSibling?.type === "if_statement") {
    return [];
  }

  return [returned(consequence), returned(alternative ?? node.nextNamedSibling)];
}

export const booleanBranches: Rule = {
  definition: define("boolean-branches", {
    ...MAINTAINABILITY_RULES["boolean-branches"],
    exceptions: "The last of several `if` that return one after the other is ignored.",
    noncompliantExample:
      "class Person\n{\n    bool IsAdult(int age)\n    {\n        if (age >= 18)\n        {\n            return true;\n        }\n        else\n        {\n            return false;\n        }\n    }\n}",
    compliantExample: "class Person\n{\n    bool IsAdult(int age) => age >= 18;\n}",
  }),
  visit(node, ctx) {
    const [yes, no] = casesOf(node);

    if (yes !== undefined && no === !yes) {
      const place = node.type === "if_statement" ? (node.children[0] ?? node) : node;

      ctx.report(place, `Use the condition${yes ? "" : ", negated,"} in place of true and false.`);
    }
  },
};

/** Whether a node is inside one of some types, before the closest statement or member. */
function isWithin(node: Node, types: ReadonlySet<string>): boolean {
  for (let n = node.parent; n; n = n.parent) {
    if (types.has(n.type)) {
      return true;
    }
  }

  return false;
}

const ATTRIBUTES = new Set(["attribute"]);

export const repeatedText: Rule = {
  definition: define("repeated-text", {
    ...MAINTAINABILITY_RULES["repeated-text"],
    exceptions: "The texts of the attributes are ignored.",
    noncompliantExample:
      'class Cache\n{\n    void Reset()\n    {\n        Save("orders-pending");\n        Load("orders-pending");\n        Clear("orders-pending");\n        Print("orders-pending");\n    }\n}',
    compliantExample:
      'class Cache\n{\n    const string Pending = "orders-pending";\n\n    void Reset()\n    {\n        Save(Pending);\n        Load(Pending);\n        Clear(Pending);\n        Print(Pending);\n    }\n}',
  }),
  check(ctx) {
    const texts: { key: string; place: Node }[] = [];

    walk(ctx.root, (node) => {
      const text = literalText(node);

      if (text !== undefined && !isWithin(node, ATTRIBUTES)) {
        texts.push({ key: text, place: node });
      }

      return text === undefined;
    });

    const limits = { max: Number(ctx.params["max"] ?? 3), length: Number(ctx.params["length"] ?? 10) };

    for (const { place, message } of Maintainability.repeatedTexts(texts, limits)) {
      ctx.report(place, message);
    }
  },
};

const NUMBERS = new Set(["integer_literal", "real_literal"]);
const PLAIN_NUMBERS = new Set([0, 1, 2]);

/** Whether a number says what it is: 0, 1 and 2, also as `1.0m`. */
const isPlainNumber = (text: string) =>
  !/^0[xb]/i.test(text) && PLAIN_NUMBERS.has(Number.parseFloat(text.replaceAll("_", "")));

/** The places where a number already has a name, or is an index. */
const NAMED = new Set([
  "attribute",
  "bracketed_argument_list",
  "enum_member_declaration",
  "field_declaration",
  "parameter",
  "property_declaration",
]);

const isConstant = (node: Node) => {
  let statement: Node | null = node;

  while (statement && statement.type !== "local_declaration_statement") {
    statement = statement.parent;
  }

  return statement !== null && hasModifier(statement, "const");
};

/** The body of a property runs code, as the one of a method does. */
function isNamedNumber(node: Node): boolean {
  for (let n: Node | null = node; n; n = n.parent) {
    if (n.type === "arrow_expression_clause" || n.type === "block") {
      return false;
    }

    if (NAMED.has(n.type)) {
      return true;
    }
  }

  return false;
}

export const magicNumber: Rule = {
  definition: define("magic-number", {
    ...MAINTAINABILITY_RULES["magic-number"],
    noncompliantExample: "class Session\n{\n    bool IsOld(int seconds) => seconds > 86400;\n}",
    compliantExample:
      "class Session\n{\n    const int Day = 86400;\n\n    bool IsOld(int seconds) => seconds > Day;\n}",
  }),
  visit(node, ctx) {
    if (NUMBERS.has(node.type) && !isPlainNumber(node.text) && !isConstant(node) && !isNamedNumber(node)) {
      ctx.report(node, `Give ${node.text} a name that says what it stands for.`);
    }
  },
};
