import ts from "typescript";
import { skipParens } from "../syntax.js";
import { constantStringValue } from "./constants.js";
import type { RuleContext } from "./context.js";
import { isConst } from "./dataflow.js";
import { resolveImportedCallee, type ImportBinding } from "./imports.js";
import { bindingOf } from "./scopes.js";

const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self", "global"]);

/** The global function a callee names: `f` or `window.f`. */
export function globalName(callee: ts.Expression): string | undefined {
  if (ts.isIdentifier(callee)) {
    return callee.text;
  }

  const isGlobalMember =
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    GLOBAL_OBJECTS.has(callee.expression.text);

  return isGlobalMember ? callee.name.text : undefined;
}

/** The identifier a callee starts with: `f` in `f()`, `cp` in `cp.exec()`. */
function calleeIdentifier(callee: ts.Expression): ts.Identifier | undefined {
  if (ts.isIdentifier(callee)) {
    return callee;
  }

  return ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression) ? callee.expression : undefined;
}

const isRequireCall = (node: ts.Expression | undefined) =>
  node !== undefined &&
  ts.isCallExpression(node) &&
  ts.isIdentifier(node.expression) &&
  node.expression.text === "require";

/** Whether a declaration names a module or a member of it: `const cp = require("m")`, `const { exec: run } = require("m")`. */
function isRequired(declaration: ts.Declaration): boolean {
  if (ts.isVariableDeclaration(declaration)) {
    return isRequireCall(declaration.initializer);
  }

  // Only a member of the module itself: a pattern inside the pattern takes something out of the member.
  const holder = ts.isBindingElement(declaration) ? declaration.parent.parent : undefined;

  return holder !== undefined && ts.isVariableDeclaration(holder) && isRequireCall(holder.initializer);
}

/**
 * Whether the callee's name (or the object of `name.member`) is declared in this file by something else than an import
 * or a `require`: a parameter or a local variable called `exec` is not `child_process.exec`.
 */
function shadowsImport(callee: ts.Expression, ctx: RuleContext): boolean {
  const name = calleeIdentifier(skipParens(callee));
  const declaration = name ? bindingOf(name, ctx) : undefined;

  if (!declaration || declaration.getSourceFile() !== ctx.sf) {
    return false;
  }

  const imported =
    ts.isImportSpecifier(declaration) ||
    ts.isImportClause(declaration) ||
    ts.isNamespaceImport(declaration) ||
    ts.isImportEqualsDeclaration(declaration) ||
    isRequired(declaration);

  return !imported;
}

/** `util.promisify(f)` calls f: the promise version is as dangerous as the function it wraps. */
function promisified(call: ts.CallExpression, ctx: RuleContext): ts.Expression | undefined {
  const [wrapped, ...others] = call.arguments;
  const wrapper = resolveImportedCallee(call.expression, ctx.imports);

  return others.length === 0 && wrapper?.module === "util" && wrapper.member === "promisify" ? wrapped : undefined;
}

/** The function a `const` with this value is another name of. */
function aliased(value: ts.Expression, ctx: RuleContext): ts.Expression | undefined {
  if (ts.isCallExpression(value)) {
    return promisified(value, ctx);
  }

  return ts.isIdentifier(value) || ts.isPropertyAccessExpression(value) ? value : undefined;
}

/** How many aliases deep a callee is followed. */
const MAX_DEPTH = 4;

/**
 * The module function a callee refers to, also through `const` aliases in the file (`const run = exec`,
 * `const run = promisify(exec)`; `const { exec: run } = cp` is not followed): an alias must not hide a dangerous call.
 */
export function resolveCallee(callee: ts.Expression, ctx: RuleContext, depth = 0): ImportBinding | undefined {
  const direct = shadowsImport(callee, ctx) ? undefined : resolveImportedCallee(callee, ctx.imports);
  const e = skipParens(callee);

  if (direct || depth > MAX_DEPTH || !ts.isIdentifier(e)) {
    return direct;
  }

  const declaration = bindingOf(e, ctx);

  if (!declaration || !ts.isVariableDeclaration(declaration) || !isConst(declaration) || !declaration.initializer) {
    return undefined;
  }

  const original = aliased(skipParens(declaration.initializer), ctx);

  return original && resolveCallee(original, ctx, depth + 1);
}

/** A string argument whose value is known: a literal, or built from constants (`const ALG = "md5"`). */
export const knownString = (node: ts.Expression | undefined, ctx: RuleContext) =>
  node ? constantStringValue(node, ctx) : undefined;
