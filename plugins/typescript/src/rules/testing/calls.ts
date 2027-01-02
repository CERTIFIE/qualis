// What the rules ask about the calls that declare tests.
import ts from "typescript";
import { stringValue } from "../expressions.js";

const TESTS = /^(it|test|specify|fit|xit|xtest|xspecify)$/;
const GROUPS = /^(describe|suite|context|fdescribe|xdescribe|xcontext)$/;
/** What follows the name of a test without declaring one: `test.step`, `test.extend`. */
const OTHERS = new Set(
  "step extend use beforeEach afterEach beforeAll afterAll before after info expect slow".split(" "),
);

/** The names of a call from the left: `it`, `only`, `each` of `it.only.each(rows)("…", …)`. */
export function chainOf(node: ts.Expression): string[] {
  if (ts.isIdentifier(node)) {
    return [node.text];
  }

  if (ts.isPropertyAccessExpression(node)) {
    return [...chainOf(node.expression), node.name.text];
  }

  if (ts.isCallExpression(node)) {
    return chainOf(node.expression);
  }

  return ts.isTaggedTemplateExpression(node) ? chainOf(node.tag) : [];
}

export interface TestCall {
  call: ts.CallExpression;
  names: string[];
  isGroup: boolean;
  /** The text of its name; undefined when it is not written there. */
  title: string | undefined;
  /** What it runs. */
  body: ts.ArrowFunction | ts.FunctionExpression | undefined;
}

/** A call that declares a test or a group of tests. */
export function testCall(node: ts.Node): TestCall | undefined {
  // `it.each(rows)` is the first half of `it.each(rows)("…", …)`.
  if (!ts.isCallExpression(node) || (ts.isCallExpression(node.parent) && node.parent.expression === node)) {
    return undefined;
  }

  const names = chainOf(node.expression);
  const [base = "", ...others] = names;
  const isGroup = GROUPS.test(base) || (TESTS.test(base) && others.includes("describe"));
  const [title] = node.arguments;
  const isText = title !== undefined && (ts.isStringLiteralLike(title) || ts.isTemplateExpression(title));

  if ((!isGroup && !TESTS.test(base)) || others.some((name) => OTHERS.has(name) || name === "todo") || !isText) {
    return undefined;
  }

  const body = node.arguments.find((arg) => ts.isArrowFunction(arg) || ts.isFunctionExpression(arg));

  return { call: node, names, isGroup, title: stringValue(title), body };
}
