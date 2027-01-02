import type { Node } from "web-tree-sitter";
import { REF } from "../references.js";
import type { Rule } from "../rule.js";
import { namedChildrenOf, walk } from "../syntax.js";
import { define } from "./define.js";
import { args, invocation, simpleName } from "./expressions.js";

const METHODS = new Set(["method_declaration", "local_function_statement"]);

/** The parameters of the methods of a file, by name; methods with more than one form are left out. */
function methodsOf(root: Node): Map<string, string[]> {
  const methods = new Map<string, string[]>();
  const overloaded = new Set<string>();

  walk(root, (node) => {
    const name = METHODS.has(node.type) ? node.childForFieldName("name")?.text : undefined;

    if (name === undefined) {
      return;
    }

    if (methods.has(name)) {
      overloaded.add(name);
    }

    const parameters = namedChildrenOf(node.childForFieldName("parameters"));

    methods.set(
      name,
      parameters.map((p) => p.childForFieldName("name")?.text ?? ""),
    );
  });

  return new Map([...methods].filter(([name]) => !overloaded.has(name)));
}

/** Methods that are called with their arguments the other way round on purpose. */
const REVERSIBLE = /compare|equal|swap|reverse|invert|flip|diff|order|sort/i;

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

/** `Width` and `width` name the same thing. */
const plainName = (name: string) => name.charAt(0).toLowerCase() + name.slice(1);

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
    noncompliantExample:
      "class Box { void Resize(int width, int height) { } void Fit(int width, int height) { Resize(height, width); } }",
    compliantExample:
      "class Box { void Resize(int width, int height) { } void Fit(int width, int height) { Resize(width, height); } }",
    references: [REF.cwe683],
  }),
  check(ctx) {
    const methods = methodsOf(ctx.root);

    walk(ctx.root, (node) => {
      const name = node.type === "invocation_expression" ? invocation(node).name : undefined;
      const parameters = name !== undefined && !REVERSIBLE.test(name) ? methods.get(name) : undefined;
      const pair =
        parameters &&
        swappedPair(
          args(node).map((arg) => plainName(simpleName(arg) ?? "")),
          parameters,
        );

      if (pair && !namedChildrenOf(node.childForFieldName("arguments")).some((a) => a.childForFieldName("name"))) {
        ctx.report(node, `"${pair[0]}" and "${pair[1]}" are in the opposite order of the parameters with these names.`);
      }
    });
  },
};
