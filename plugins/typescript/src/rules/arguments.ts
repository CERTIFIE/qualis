import ts from "typescript";
import { isFunctionWithBody } from "../functions.js";
import { REF } from "../references.js";
import type { Rule, RuleContext } from "./context.js";
import { define } from "./define.js";
import { simpleName } from "./expressions.js";
import { bindingOf } from "./scopes.js";

/** The names of the parameters of the function a call runs. */
function parameterNames(call: ts.CallExpression, ctx: RuleContext): string[] {
  const signature = ctx.checker?.getResolvedSignature(call);

  if (signature?.declaration) {
    return signature.parameters.map((p) => p.name);
  }

  const declaration = ts.isIdentifier(call.expression) ? bindingOf(call.expression, ctx) : undefined;
  const fn = declaration && ts.isVariableDeclaration(declaration) ? declaration.initializer : declaration;

  return fn && isFunctionWithBody(fn) ? fn.parameters.map((p) => p.name.getText()) : [];
}

/** Functions that are called with their arguments the other way round on purpose. */
const REVERSIBLE = /compare|equal|swap|reverse|invert|flip|diff|order|sort/i;

/** The first two arguments that have each the name of the parameter of the other. */
function swappedPair(args: readonly string[], parameters: readonly string[]): [string, string] | undefined {
  for (const [i, name] of args.entries()) {
    const j = parameters.indexOf(name);
    const other = args[j];

    if (name.length > 1 && j > i && other !== undefined && other === parameters[i]) {
      return [name, other];
    }
  }

  return undefined;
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
    noncompliantExample:
      "function resize(width: number, height: number) {}\nexport const fit = (width: number, height: number) => resize(height, width);",
    compliantExample:
      "function resize(width: number, height: number) {}\nexport const fit = (width: number, height: number) => resize(width, height);",
    references: [REF.cwe683],
  }),
  visit(node, ctx) {
    if (!ts.isCallExpression(node) || node.arguments.length < 2) {
      return;
    }

    const args = node.arguments.map((arg) => simpleName(arg) ?? "");
    const isNamed = args.filter((name) => name !== "").length > 1;

    if (!isNamed || REVERSIBLE.test(simpleName(node.expression) ?? "")) {
      return;
    }

    const pair = swappedPair(args, parameterNames(node, ctx));

    if (pair) {
      ctx.report(node, `"${pair[0]}" and "${pair[1]}" are in the opposite order of the parameters with these names.`);
    }
  },
};
