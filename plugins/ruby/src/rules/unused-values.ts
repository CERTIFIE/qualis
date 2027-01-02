import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { childrenOf, operatorOf, sameNode, walk } from "../syntax.js";
import { define } from "./define.js";
import { callOf, constantName } from "./expressions.js";
import { bodyAround, isValueUsed } from "./values.js";

/** The methods that give a new value and have a twin with `!` that changes the object. */
const PURE = new Set(
  (
    "strip lstrip rstrip chomp chop squeeze upcase downcase capitalize swapcase gsub sub tr " +
    "sort uniq compact flatten reverse shuffle merge squish"
  ).split(" "),
);

export const ignoredResult: Rule = {
  definition: define("ignored-result", {
    name: "The result of a method that changes nothing should be used",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description:
      "Reports calls such as `text.strip` or `list.uniq` whose result is not used. These methods return a new value and leave the object as it was.",
    rationale:
      "Without using the result, the call has no effect: the code goes on with the old value (CWE-252). Use the result, or the method with `!` that changes the object.",
    noncompliantExample: "def clean(name)\n  name.strip\n  name\nend",
    compliantExample: "def clean(name)\n  name.strip\nend",
    references: [REF.rubyString, REF.cwe252],
  }),
  visit(node, ctx) {
    const { receiver, name = "" } = node.type === "call" ? callOf(node) : { receiver: null };

    if (receiver && PURE.has(name) && !constantName(receiver) && !isValueUsed(node)) {
      ctx.report(node, `${name} returns a new value and changes nothing; use what it returns, or ${name}!.`);
    }
  },
};

const COLLECTIONS = new Set(["Array", "Hash", "Set"]);

/** `[]`, `{}`, `Set.new`: a collection made here, which nothing else knows. */
function isNewCollection(value: Node | null): boolean {
  if (value?.type === "array" || value?.type === "hash") {
    return true;
  }

  const { receiver, name } = value?.type === "call" ? callOf(value) : { receiver: null, name: undefined };

  return name === "new" && COLLECTIONS.has(constantName(receiver) ?? "");
}

const WRITES = new Set("push append unshift prepend add store delete clear concat insert".split(" "));

/** Whether a use of a collection only changes it: `list << x`, `list.push(x)`, `map[key] = x`. */
function onlyWrites(use: Node): boolean {
  const { parent } = use;

  switch (parent?.type) {
    case "binary":
      return operatorOf(parent) === "<<" && sameNode(childrenOf(parent)[0], use) && !isValueUsed(parent);
    case "call":
      return sameNode(callOf(parent).receiver, use) && WRITES.has(callOf(parent).name ?? "") && !isValueUsed(parent);
    case "element_reference":
      return (
        parent.parent?.type === "assignment" &&
        sameNode(parent.parent.childForFieldName("left"), parent) &&
        !isValueUsed(parent.parent)
      );
    case "assignment":
      return sameNode(parent.childForFieldName("left"), use) && !isValueUsed(parent);
    default:
      return false;
  }
}

export const unreadCollection: Rule = {
  definition: define("unread-collection", {
    name: "A collection that is filled should also be read",
    type: "bug",
    severity: "major",
    effortMinutes: 10,
    description: "Reports arrays, hashes and sets created in a method that get elements and are never read.",
    rationale:
      "Filling a collection nobody reads is work without an effect. Often the code that should use it is missing, or uses another collection by mistake (CWE-563).",
    noncompliantExample: "def check(rows)\n  errors = []\n  rows.each { |row| errors << row }\n  true\nend",
    compliantExample: "def check(rows)\n  errors = []\n  rows.each { |row| errors << row }\n  errors.empty?\nend",
    references: [REF.cwe563],
  }),
  visit(node, ctx) {
    const name = node.type === "assignment" ? node.childForFieldName("left") : null;
    const body = bodyAround(node);

    // Outside a method, a template or another file may read the variable.
    if (name?.type !== "identifier" || !isNewCollection(node.childForFieldName("right")) || body.type === "program") {
      return;
    }

    const uses: Node[] = [];

    walk(body, (inside) => {
      const isMethodName = sameNode(inside.parent?.childForFieldName("method"), inside);

      if (inside.type === "identifier" && inside.text === name.text && !isMethodName && !sameNode(name, inside)) {
        uses.push(inside);
      }
    });

    if (uses.length > 0 && uses.every(onlyWrites)) {
      ctx.report(name, `"${name.text}" is filled but never read.`);
    }
  },
};
