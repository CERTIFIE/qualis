// Tests that do not check what they seem to.
import ts from "typescript";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { propertyNameText } from "../expressions.js";
import { containsNode } from "../values.js";
import { chainOf, testCall, type TestCall } from "./calls.js";

/** Whether the options of a test have one with a value that is not false: `{ only: true }`, `{ skip: "slow" }`. */
const hasOption = ({ call }: TestCall, name: string) =>
  call.arguments
    .filter(ts.isObjectLiteralExpression)
    .flatMap((object) => object.properties.filter(ts.isPropertyAssignment))
    .some((p) => propertyNameText(p.name) === name && p.initializer.kind !== ts.SyntaxKind.FalseKeyword);

export const focusedTest: Rule = {
  definition: define("focused-test", {
    equivalents: { eslint: ["vitest/no-focused-tests", "jest/no-focused-tests"] },
    name: "A test should not exclude the others",
    type: "bug",
    severity: "critical",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 2,
    description: "Reports `it.only`, `describe.only`, `fit` and the similar forms.",
    rationale:
      "Only that test runs: the others are left out without a word, and the results stay green while the code breaks.",
    noncompliantExample: "it.only('adds', () => { expect(1 + 1).toBe(2); });",
    compliantExample: "it('adds', () => { expect(1 + 1).toBe(2); });",
    references: [REF.vitestOnly],
  }),
  visit(node, ctx) {
    const test = testCall(node);
    const [base = "", ...others] = test?.names ?? [];

    if (test && (others.includes("only") || /^f(it|describe)$/.test(base) || hasOption(test, "only"))) {
      ctx.report(test.call.expression, "Only this runs, and all the other tests are left out.");
    }
  },
};

export const skippedTest: Rule = {
  definition: define("skipped-test", {
    equivalents: { eslint: ["vitest/no-disabled-tests", "jest/no-disabled-tests"] },
    name: "Tests should not stay switched off",
    type: "code-smell",
    severity: "minor",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 15,
    description: "Reports `it.skip`, `describe.skip`, `xit` and the similar forms.",
    rationale:
      "A test that is switched off protects nothing, and is soon forgotten. Repair it, or remove it with what it tested.",
    noncompliantExample: "it.skip('adds', () => { expect(1 + 1).toBe(2); });",
    compliantExample: "it('adds', () => { expect(1 + 1).toBe(2); });",
    references: [REF.vitestSkip],
  }),
  visit(node, ctx) {
    const test = testCall(node);
    const [base = "", ...others] = test?.names ?? [];

    if (test && (others.includes("skip") || base.startsWith("x") || hasOption(test, "skip"))) {
      ctx.report(test.call.expression, "This test does not run; repair it or remove it.");
    }
  },
};

/** Calls that fail when something is not as it should: also the queries of Testing Library and the waits of browsers. */
const CHECKS =
  /expect|assert|should|verify|snapshot|^(fail|cy|t|throws?|rejects|ok|equal|deepEqual|strictEqual|plan)$|^(get|find)(All)?By|^waitFor|^check[A-Z]/i;
/** A test that runs some code to see that nothing is thrown says it in its name. */
const SMOKE = /\b(not|without|never|no)\b.*\b(throw|throws|crash|crashes|fail|fails|error|errors|throwing|crashing)\b/i;

/** The names of the functions of the file that check something, also through each other. */
function checkingFunctions(sf: ts.SourceFile): Set<string> {
  const bodies = new Map<string, ts.Node>();
  const visit = (node: ts.Node): void => {
    const isHolder = ts.isFunctionDeclaration(node) || ts.isVariableDeclaration(node);
    const body = isHolder && (ts.isFunctionDeclaration(node) ? node.body : node.initializer);

    if (isHolder && body && node.name && ts.isIdentifier(node.name)) {
      bodies.set(node.name.text, body);
    }

    ts.forEachChild(node, visit);
  };

  visit(sf);

  const found = new Set<string>();
  let size = -1;

  while (size !== found.size) {
    size = found.size;

    for (const [name, body] of bodies) {
      if (!found.has(name) && containsNode(body, (n) => isCheck(n, found))) {
        found.add(name);
      }
    }
  }

  return found;
}

const isCheck = (node: ts.Node, functions: ReadonlySet<string>): boolean => {
  const names = ts.isCallExpression(node) ? chainOf(node.expression) : [];

  return names.some((name) => CHECKS.test(name)) || functions.has(names[0] ?? "") || names[0] === "should";
};

/** `await run(…);` with a function of a file next to the test: it can hold the checks. */
function isHelperCall(node: ts.Node, ctx: RuleContext): boolean {
  const e = ts.isExpressionStatement(node) ? node.expression : undefined;
  const call = e && ts.isAwaitExpression(e) ? e.expression : e;
  const [name = ""] = call && ts.isCallExpression(call) ? chainOf(call.expression) : [];

  return /^\.\/|(test|spec|helper|util|support|fixture)/i.test(ctx.imports.get(name)?.module ?? "");
}

export const testWithoutCheck: Rule = {
  definition: define("test-without-check", {
    equivalents: { eslint: ["vitest/expect-expect", "jest/expect-expect"] },
    name: "A test should check something",
    type: "code-smell",
    severity: "major",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 10,
    description: "Reports tests that never call `expect`, `assert` or a function of the file that does.",
    rationale: "Such a test passes whatever the code does: it gives a green result, and coverage, without checking.",
    exceptions:
      "Tests whose name says that the code must not fail (“does not throw”) and tests that call a helper of another file are ignored.",
    noncompliantExample: "it('adds', () => { add(1, 1); });",
    compliantExample: "it('adds', () => { expect(add(1, 1)).toBe(2); });",
    references: [REF.vitestExpect],
  }),
  check(ctx) {
    let functions: Set<string> | undefined;
    const visit = (node: ts.Node): void => {
      const test = testCall(node);

      ts.forEachChild(node, visit);

      if (!test?.body || test.isGroup || SMOKE.test(test.title ?? "")) {
        return;
      }

      functions ??= checkingFunctions(ctx.sf);
      const known = functions;

      if (!containsNode(test.body.body, (n) => isCheck(n, known) || isHelperCall(n, ctx))) {
        ctx.report(test.call.expression, "This test checks nothing: it passes whatever the code does.");
      }
    };

    visit(ctx.sf);
  },
};

/** The words of an assertion that say nothing until something follows them, or until they are called. */
const UNFINISHED = /^(to[A-Z]\w*|not|resolves|rejects|to|be|a|an|equal|eql|include|throw|have|soft)$/;

/** Whether an expression starts from `expect(value)`. */
const startsWithExpect = (node: ts.Expression): boolean => {
  if (ts.isPropertyAccessExpression(node)) {
    return startsWithExpect(node.expression);
  }

  return ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "expect";
};

export const unfinishedCheck: Rule = {
  definition: define("unfinished-check", {
    equivalents: { eslint: ["vitest/valid-expect", "jest/valid-expect"] },
    name: "An assertion should be complete",
    type: "bug",
    severity: "critical",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 5,
    description: "Reports `expect(value)` with nothing after it, and matchers written without their parentheses.",
    rationale: "Nothing is compared, so the test passes also when the value is wrong.",
    noncompliantExample: "it('adds', () => { expect(add(1, 1)).toBe; });",
    compliantExample: "it('adds', () => { expect(add(1, 1)).toBe(2); });",
    references: [REF.vitestExpect],
  }),
  visit(node, ctx) {
    const e = ts.isExpressionStatement(node) ? node.expression : undefined;
    const inner = e && ts.isAwaitExpression(e) ? e.expression : e;

    if (!inner || !startsWithExpect(inner)) {
      return;
    }

    if (ts.isCallExpression(inner) || (ts.isPropertyAccessExpression(inner) && UNFINISHED.test(inner.name.text))) {
      ctx.report(node, "This compares nothing; finish the assertion, for example with .toBe(value).");
    }
  },
};

export const duplicateTestName: Rule = {
  definition: define("duplicate-test-name", {
    equivalents: { eslint: ["vitest/no-identical-title", "jest/no-identical-title"] },
    name: "Two tests should not have the same name",
    type: "code-smell",
    severity: "minor",
    scope: "test",
    tags: ["tests"],
    effortMinutes: 5,
    description: "Reports a test with the name of another one of the same group.",
    rationale:
      "When one fails, the report does not say which. Often the second is a copy that was never finished, and checks the same thing.",
    noncompliantExample:
      "it('adds', () => { expect(add(1, 1)).toBe(2); });\nit('adds', () => { expect(add(2, 2)).toBe(4); });",
    compliantExample:
      "it('adds', () => { expect(add(1, 1)).toBe(2); });\nit('adds larger numbers', () => { expect(add(2, 2)).toBe(4); });",
    references: [REF.vitestTest],
  }),
  visit(node, ctx) {
    if (!ts.isSourceFile(node) && !ts.isBlock(node)) {
      return;
    }

    const titles = new Set<string>();

    for (const statement of node.statements) {
      const test = ts.isExpressionStatement(statement) ? testCall(statement.expression) : undefined;

      if (!test || test.isGroup || test.title === undefined) {
        continue;
      }

      if (titles.has(test.title)) {
        ctx.report(test.call.expression, `Another test of this group is called “${test.title}”.`);
      }

      titles.add(test.title);
    }
  },
};
