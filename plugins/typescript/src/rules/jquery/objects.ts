// What is jQuery in a file: `$`, and the objects it gives.
import ts from "typescript";
import type { RuleContext } from "../context.js";
import { bindingOf } from "../scopes.js";
import { bare } from "../security/request.js";
import { methodCall } from "../values.js";

const NAMES = /^(\$|jQuery)$/;

/** Whether a name is jQuery: a global, the parameter of `(function ($) { … })(jQuery)`, or the import of its package. */
export function isJquery(node: ts.Expression, ctx: RuleContext): boolean {
  const e = bare(node);

  // `window.jQuery`.
  if (ts.isPropertyAccessExpression(e)) {
    return e.name.text === "jQuery" && ts.isIdentifier(e.expression) && e.expression.text === "window";
  }

  if (!ts.isIdentifier(e) || !NAMES.test(e.text)) {
    return false;
  }

  const imported = ctx.imports.get(e.text);
  const declaration = imported ? undefined : bindingOf(e, ctx);

  if (imported) {
    return /^jquery(\/|$)/.test(imported.module);
  }

  // Cheerio and the tools that drive a browser call `$` a variable of theirs.
  return !declaration || ts.isParameter(declaration) || isGlobal(declaration);
}

/** `declare const $: JQueryStatic`, and the types of the package. */
const isGlobal = (declaration: ts.Declaration) =>
  (ts.getCombinedModifierFlags(declaration) & ts.ModifierFlags.Ambient) !== 0 ||
  declaration.getSourceFile().isDeclarationFile;

/** The call of `$` or of one of its functions: `$.ajax({ … })`. */
export function utilityCall(
  node: ts.Node,
  ctx: RuleContext,
): { name: string; args: readonly ts.Expression[] } | undefined {
  const call = methodCall(node);

  return call && isJquery(call.object, ctx) ? { name: call.name, args: call.args } : undefined;
}

/** `$("…")`: the elements that match a selector, or the ones an HTML text makes. */
export function selection(node: ts.Node, ctx: RuleContext): ts.CallExpression | undefined {
  return ts.isCallExpression(node) && isJquery(node.expression, ctx) ? node : undefined;
}

/** Whether an expression is a jQuery object: `$("a").find("b")`, and by custom a variable such as `$list`. */
export function isSelection(node: ts.Expression, ctx: RuleContext): boolean {
  const e = bare(node);

  if (ts.isIdentifier(e)) {
    return /^\$[a-z]/i.test(e.text);
  }

  const call = methodCall(e);

  return selection(e, ctx) !== undefined || (call !== undefined && isSelection(call.object, ctx));
}
