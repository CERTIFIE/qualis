// What the rules ask about JSX.
import ts from "typescript";
import { skipParens } from "../../syntax.js";
import { containsNode } from "../values.js";

export type JsxOpening = ts.JsxOpeningElement | ts.JsxSelfClosingElement;
export type Component = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction;

export const isJsx = (node: ts.Node): node is ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment =>
  ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node);

export const openingOf = (node: ts.JsxElement | ts.JsxSelfClosingElement): JsxOpening =>
  ts.isJsxElement(node) ? node.openingElement : node;

/** An attribute of an element, by the name it is written with. */
export const attributeOf = (opening: JsxOpening, name: string): ts.JsxAttribute | undefined =>
  opening.attributes.properties.filter(ts.isJsxAttribute).find((a) => ts.isIdentifier(a.name) && a.name.text === name);

/** The expression between the braces of an attribute. */
export function valueOf(attribute: ts.JsxAttribute | undefined): ts.Expression | undefined {
  const value = attribute?.initializer;

  return value && ts.isJsxExpression(value) ? value.expression && skipParens(value.expression) : value;
}

export const hasSpread = (opening: JsxOpening) => opening.attributes.properties.some(ts.isJsxSpreadAttribute);

const isComponentNode = (node: ts.Node): node is Component =>
  ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node);

/** The values a function returns, without those of the functions inside it. */
export function returnedBy(fn: ts.SignatureDeclaration & { body?: ts.Node | undefined }): ts.Expression[] {
  const { body } = fn;

  if (!body) {
    return [];
  }

  if (!ts.isBlock(body)) {
    return [skipParens(body as ts.Expression)];
  }

  const values: ts.Expression[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isReturnStatement(node) && node.expression) {
      values.push(skipParens(node.expression));
    } else if (!ts.isFunctionLike(node)) {
      ts.forEachChild(node, visit);
    }
  };

  ts.forEachChild(body, visit);

  return values;
}

/** The elements an expression gives: both sides of a choice, what follows an `&&`. */
export function elementsIn(node: ts.Expression): (ts.JsxElement | ts.JsxSelfClosingElement | ts.JsxFragment)[] {
  const e = skipParens(node);

  if (isJsx(e)) {
    return [e];
  }

  if (ts.isConditionalExpression(e)) {
    return [...elementsIn(e.whenTrue), ...elementsIn(e.whenFalse)];
  }

  const isChoice =
    ts.isBinaryExpression(e) &&
    [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken].includes(
      e.operatorToken.kind,
    );

  return isChoice ? [...elementsIn(e.left), ...elementsIn(e.right)] : [];
}

/** The name of a function: its own, or the one of the variable that holds it. */
function nameOf(fn: Component): ts.Identifier | undefined {
  if (fn.name) {
    return fn.name;
  }

  const { parent } = fn;

  return ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name) ? parent.name : undefined;
}

/** The name of a component: a function with a capital letter that gives elements. */
export function componentName(node: ts.Node): ts.Identifier | undefined {
  const name = isComponentNode(node) ? nameOf(node) : undefined;
  const isComponent =
    name !== undefined && /^[A-Z]/.test(name.text) && isComponentNode(node) && returnedBy(node).some(givesElements);

  return isComponent ? name : undefined;
}

const givesElements = (value: ts.Expression) => elementsIn(value).length > 0 || containsNode(value, isJsx);

/** The component or the hook a node is in. */
export const componentAround = (node: ts.Node): Component | undefined =>
  ts.findAncestor(
    node.parent,
    (n): n is Component =>
      isComponentNode(n) && (componentName(n) !== undefined || /^use[A-Z]/.test(nameOf(n)?.text ?? "")),
  );
