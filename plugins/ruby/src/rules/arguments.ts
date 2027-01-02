import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { METHODS, walk } from "../syntax.js";
import { define } from "./define.js";
import { callOf } from "./expressions.js";
import { positionalParameters } from "./values.js";

/** Methods that are called with their arguments the other way round on purpose. */
const REVERSIBLE = /compare|equal|swap|reverse|invert|flip|diff|order|sort/i;

/** The name an argument says: `width` for `width`, `@width` and `box.width`. */
function nameOf(arg: Node): string {
  const { name = "" } = arg.type === "call" ? callOf(arg) : { name: arg.text.replace(/^@+/, "") };

  return /^\w+$/.test(name) ? name : "";
}

/** The first two arguments that have each the name of the parameter of the other. */
function swappedPair(names: readonly string[], parameters: readonly string[]): [string, string] | undefined {
  for (const [i, name] of names.entries()) {
    const j = parameters.indexOf(name);
    const other = names[j];

    if (name.length > 1 && j > i && other !== undefined && other === parameters[i]) {
      return [name, other];
    }
  }

  return undefined;
}

/** Starts a walk from the root of the file. */
function rootOf(node: Node): Node {
  let n = node;

  while (n.parent) {
    n = n.parent;
  }

  return n;
}

export const swappedArguments: Rule = {
  definition: define("swapped-arguments", {
    name: "Arguments should be in the order of the parameters",
    type: "bug",
    severity: "critical",
    effortMinutes: 5,
    description: "Reports calls with two arguments that have each the name of the parameter of the other.",
    rationale:
      "When the types are the same, nothing else says that two arguments are in the wrong order: the function works on the wrong values (CWE-683).",
    exceptions: "One-letter names, and functions that compare or swap their arguments, are ignored.",
    noncompliantExample: "def resize(width, height)\nend\n\ndef fit(width, height)\n  resize(height, width)\nend",
    compliantExample: "def resize(width, height)\nend\n\ndef fit(width, height)\n  resize(width, height)\nend",
    references: [REF.cwe683],
  }),
  visit(node, ctx) {
    const method = METHODS.has(node.type) ? node.childForFieldName("name")?.text : undefined;
    const parameters = positionalParameters(node);

    if (method === undefined || parameters.length < 2 || REVERSIBLE.test(method)) {
      return;
    }

    walk(rootOf(node), (inside) => {
      const { name, args } = inside.type === "call" ? callOf(inside) : { name: undefined, args: [] };
      const pair = name === method ? swappedPair(args.map(nameOf), parameters) : undefined;

      if (pair) {
        ctx.report(
          inside,
          `"${pair[0]}" and "${pair[1]}" are in the opposite order of the parameters with these names.`,
        );
      }
    });
  },
};
