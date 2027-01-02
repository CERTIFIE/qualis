// The shape of the code: long or deep methods, copies, conditions that say less than they seem to.
import type { Node } from "web-tree-sitter";
import { Maintainability, MAINTAINABILITY_RULES } from "@qualis/plugin-api";
import type { Rule, RuleContext } from "../rule.js";
import { nameNode, namedChildrenOf, statementsOf, walk } from "../syntax.js";
import { define } from "./define.js";
import { literalText, unwrap } from "./expressions.js";
import { codeOf } from "./values.js";

/** A method of 102 lines. */
const LONG = ["def report(order)", ...Array.from({ length: 100 }, (_, i) => `  write(order.line${i})`), "end"];

export const functionTooLong: Rule = {
  definition: define("function-too-long", {
    ...MAINTAINABILITY_RULES["function-too-long"],
    noncompliantExample: LONG.join("\n"),
    compliantExample: "def report(order)\n  write_header(order)\n  order.lines.each { |line| write_line(line) }\nend",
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
      "def pay(orders)\n  for order in orders\n    if order.open?\n      for line in order.lines\n        if line.due?\n          while line.rest > 0\n            line.rest -= take(line)\n          end\n        end\n      end\n    end\n  end\nend",
    compliantExample:
      "def pay(orders)\n  orders.select(&:open?).each do |order|\n    order.lines.select(&:due?).each { |line| pay_line(line) }\n  end\nend",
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
    noncompliantExample: 'def level(value)\n  value > 100 ? "high" : (value > 10 ? "medium" : "low")\nend',
    compliantExample: 'def level(value)\n  return "high" if value > 100\n\n  value > 10 ? "medium" : "low"\nend',
  }),
  visit(node, ctx) {
    let parent = node.parent;

    while (parent?.type === "parenthesized_statements") {
      parent = parent.parent;
    }

    if (node.type === "conditional" && parent?.type === "conditional") {
      ctx.report(node, "This ?: is inside another one; use an if, or a case.");
    }
  },
};

export const duplicateFunction: Rule = {
  definition: define("duplicate-function", {
    ...MAINTAINABILITY_RULES["duplicate-function"],
    noncompliantExample:
      "def price(order)\n  net = order.net\n  tax = net * order.rate\n  net + tax\nend\n\ndef total(order)\n  net = order.net\n  tax = net * order.rate\n  net + tax\nend",
    compliantExample:
      "def price(order)\n  net = order.net\n  tax = net * order.rate\n  net + tax\nend\n\ndef total(orders)\n  orders.sum { |order| price(order) }\nend",
  }),
  check(ctx) {
    // The same names mean the same only in the same class.
    const keyOf = ({ node }: RuleContext["functions"][number]) =>
      [node.parent?.id ?? "", node.childForFieldName("parameters"), node.childForFieldName("body")]
        .map((part) => (part !== null && typeof part === "object" ? codeOf(part) : part))
        .join("\n");

    for (const { fn, message } of Maintainability.sameFunctions(ctx.functions, keyOf)) {
      ctx.report(nameNode(fn.node), message);
    }
  },
};

/** The only statement of a branch; a comment beside it counts as another one, because it explains it. */
function onlyStatement(branch: Node | null | undefined): Node | undefined {
  const [first, ...others] = (branch?.namedChildren ?? []).filter((child) => child !== null);

  return others.length === 0 ? first : undefined;
}

/** Whether a comment follows the condition: it is there to explain it. */
const isExplained = (node: Node) => node.namedChildren.some((child) => child?.type === "comment");

const isPlainIf = (node: Node | undefined): node is Node =>
  node?.type === "if" && node.isNamed && node.childForFieldName("alternative") === null;

/** A condition that gives a name to a value: the inner one often uses it. */
const hasAssignment = (node: Node | null) => node !== null && unwrap(node).type.endsWith("assignment");

export const mergeableIf: Rule = {
  definition: define("mergeable-if", {
    ...MAINTAINABILITY_RULES["mergeable-if"],
    noncompliantExample: "if user.active?\n  if user.key?\n    unlock\n  end\nend",
    compliantExample: "unlock if user.active? && user.key?",
  }),
  visit(node, ctx) {
    const inner = isPlainIf(node) ? onlyStatement(node.childForFieldName("consequence")) : undefined;

    if (isPlainIf(inner) && !isExplained(node) && !hasAssignment(node.childForFieldName("condition"))) {
      ctx.report(inner.children[0] ?? inner, "Merge this if with the one around it, with &&.");
    }
  },
};

/** `true` or `false`, when a branch or an expression is only one of them. */
function booleanOf(node: Node | null): boolean | undefined {
  const inner = node?.type === "then" || node?.type === "else" ? onlyStatement(node) : node;
  const value = inner?.type === "return" ? namedChildrenOf(namedChildrenOf(inner)[0])[0] : inner;

  return value?.type === "true" || value?.type === "false" ? value.type === "true" : undefined;
}

export const booleanBranches: Rule = {
  definition: define("boolean-branches", {
    ...MAINTAINABILITY_RULES["boolean-branches"],
    noncompliantExample: "def adult?(age)\n  if age >= 18\n    true\n  else\n    false\n  end\nend",
    compliantExample: "def adult?(age)\n  age >= 18\nend",
  }),
  visit(node, ctx) {
    if (!["if", "unless", "conditional"].includes(node.type) || !node.isNamed) {
      return;
    }

    const yes = booleanOf(node.childForFieldName("consequence"));
    const no = booleanOf(node.childForFieldName("alternative"));

    if (yes !== undefined && no === !yes) {
      const isNegated = yes === (node.type === "unless");

      ctx.report(
        node.type === "conditional" ? node : (node.children[0] ?? node),
        `Use the condition${isNegated ? ", negated," : ""} in place of true and false.`,
      );
    }
  },
};

/** The calls whose text names a file. */
const LOADS = new Set(["require", "require_relative", "load", "autoload"]);

const isLoaded = (node: Node) => {
  const call = node.parent?.parent;

  return call?.type === "call" && LOADS.has(call.childForFieldName("method")?.text ?? "");
};

export const repeatedText: Rule = {
  definition: define("repeated-text", {
    ...MAINTAINABILITY_RULES["repeated-text"],
    exceptions: "The names of the files given to `require` are ignored.",
    noncompliantExample:
      'save("orders-pending")\nload_list("orders-pending")\nclear("orders-pending")\nprint("orders-pending")',
    compliantExample: 'PENDING = "orders-pending"\n\nsave(PENDING)\nload_list(PENDING)\nclear(PENDING)\nprint(PENDING)',
  }),
  visit(root, ctx) {
    if (root.type !== "program") {
      return;
    }

    const texts: { key: string; place: Node }[] = [];

    walk(root, (node) => {
      const text = node.type === "string" ? literalText(node) : undefined;

      if (text !== undefined && !isLoaded(node)) {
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

const PLAIN_NUMBERS = new Set([0, 1, 2]);
/** The places where a number already has a name, or is an index. */
const NAMED = new Set(["element_reference", "optional_parameter", "keyword_parameter", "pair"]);

/** Whether a number is the value of a constant, a parameter, an option or an index, or says its unit: `5.minutes`. */
function isNamedNumber(node: Node): boolean {
  for (let n: Node | null = node; n; n = n.parent) {
    const isConstant = n.type === "assignment" && n.childForFieldName("left")?.type === "constant";

    if (NAMED.has(n.type) || isConstant) {
      return true;
    }

    if (statementsOf(n).length > 0) {
      return false;
    }
  }

  return false;
}

const hasUnit = (node: Node) =>
  node.parent?.type === "call" && node.parent.childForFieldName("receiver")?.id === node.id;

export const magicNumber: Rule = {
  definition: define("magic-number", {
    ...MAINTAINABILITY_RULES["magic-number"],
    exceptions:
      "The values of constants and options, the default values of the parameters, the indexes and the numbers with their unit (`5.minutes`) are ignored.",
    noncompliantExample: "def old?(seconds)\n  seconds > 86_400\nend",
    compliantExample: "DAY = 86_400\n\ndef old?(seconds)\n  seconds > DAY\nend",
  }),
  visit(node, ctx) {
    const isNumber = node.type === "integer" || node.type === "float";
    const isPlain = isNumber && PLAIN_NUMBERS.has(Number(node.text.replaceAll("_", "")));

    if (isNumber && !isPlain && !hasUnit(node) && !isNamedNumber(node)) {
      ctx.report(node, `Give ${node.text} a name that says what it stands for.`);
    }
  },
};
