// Tests that drive a browser, with Playwright or Cypress.
import ts from "typescript";
import type { RuleDefinition } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import { skipParens } from "../../syntax.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { stringValue } from "../expressions.js";
import { isTrue, optionOf } from "../security/options.js";
import { containsNode, methodCall } from "../values.js";
import { chainOf, testCall } from "./calls.js";

const importsFrom = (ctx: RuleContext, module: RegExp) =>
  [...ctx.imports.values()].some((binding) => module.test(binding.module));

/** Whether the file drives the browser with Playwright. */
const usesPlaywright = (ctx: RuleContext) => importsFrom(ctx, /^(@playwright\/test|playwright(-\w+)?)$/);

/** `cy.get("a").click()`: a chain of Cypress. */
const isCypress = (node: ts.Expression) => chainOf(node)[0] === "cy";

/** The browser tests of a rule: bugs or code smells of the test code only. */
const SHARED: Pick<RuleDefinition, "scope" | "tags"> = { scope: "test", tags: ["tests", "browser"] };

export const fixedWait: Rule = {
  definition: define("fixed-wait-in-test", {
    ...SHARED,
    equivalents: { eslint: ["playwright/no-wait-for-timeout", "cypress/no-unnecessary-waiting"] },
    name: "A test should wait for something, not for some time",
    type: "code-smell",
    severity: "major",
    effortMinutes: 10,
    description: "Reports `page.waitForTimeout()` of Playwright and `cy.wait()` of Cypress with a number.",
    rationale:
      "On a slow machine the time is not enough and the test fails without a reason; on a fast one it is lost at every run. Wait for what the next step needs: an element, a text, an answer.",
    noncompliantExample: "await page.waitForTimeout(3000);",
    compliantExample: "await expect(page.getByText('Saved')).toBeVisible();",
    references: [REF.playwrightWaiting, REF.cypressWaiting],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const [time] = call?.args ?? [];
    const isTimed = call?.name === "wait" && isCypress(call.object) && time !== undefined && ts.isNumericLiteral(time);

    if (isTimed || call?.name === "waitForTimeout") {
      ctx.report(node, "Wait for what the next step needs, such as an element or an answer, not for some time.");
    }
  },
};

export const networkIdleWait: Rule = {
  definition: define("network-idle-wait", {
    ...SHARED,
    equivalents: { eslint: ["playwright/no-networkidle"] },
    name: "A test should not wait for the network to be quiet",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 10,
    description: "Reports the state `networkidle` of Playwright in `waitForLoadState()` and in `waitUntil`.",
    rationale:
      "It only means that for half a second no request started: a page that updates itself never gets there, and another one gets there before it is ready. The documentation of Playwright advises against it and says to check what the page shows.",
    noncompliantExample: "await page.goto('/orders', { waitUntil: 'networkidle' });",
    compliantExample: "await page.goto('/orders');\nawait expect(page.getByRole('table')).toBeVisible();",
    references: [REF.playwrightLoadState, REF.playwrightAssertions],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const isState = call?.name === "waitForLoadState" && stringValue(call.args[0]) === "networkidle";
    const isOption = ts.isObjectLiteralExpression(node) && stringValue(optionOf(node, "waitUntil")) === "networkidle";

    if (isState || isOption) {
      ctx.report(node, "A quiet network does not mean that the page is ready; wait for what the page shows.");
    }
  },
};

const DEBUG = /^(debug|logTestingPlaygroundURL)$/;

export const debugInTest: Rule = {
  definition: define("debug-command-in-test", {
    ...SHARED,
    equivalents: {
      eslint: [
        "playwright/no-page-pause",
        "cypress/no-debug",
        "cypress/no-pause",
        "testing-library/no-debugging-utils",
      ],
    },
    name: "Commands used to debug a test should not stay in it",
    type: "code-smell",
    severity: "major",
    effortMinutes: 2,
    description:
      "Reports `page.pause()` of Playwright, `cy.pause()` and `cy.debug()` of Cypress, `screen.debug()` and `screen.logTestingPlaygroundURL()` of Testing Library.",
    rationale:
      "`pause()` stops the run until somebody presses a button, and in the pipeline nobody does; the others fill the log and hide the messages that matter.",
    noncompliantExample: "cy.get('form').pause();",
    compliantExample: "cy.get('form').should('be.visible');",
    references: [REF.playwrightDebug, REF.cypressDebug, REF.testingDebug],
  }),
  visit(node, ctx) {
    const call = methodCall(node);

    if (!call) {
      return;
    }

    const owner = chainOf(call.object).at(-1) ?? "";
    const isPause = call.name === "pause" && /^(page|popup)$/i.test(owner);
    const isCommand = isCypress(call.object) && /^(pause|debug)$/.test(call.name);

    if (isPause || isCommand || (DEBUG.test(call.name) && owner === "screen")) {
      ctx.report(node, "This is left from debugging the test; remove it.");
    }
  },
};

const ACTIONS = new Set(
  "click dblclick rightclick check uncheck hover fill type clear select selectOption selectFile tap dragTo setChecked trigger dragAndDrop".split(
    " ",
  ),
);

export const forcedAction: Rule = {
  definition: define("forced-action", {
    ...SHARED,
    equivalents: { eslint: ["playwright/no-force-option", "cypress/no-force"] },
    name: "A test should act as a user can",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 15,
    description: "Reports the option `force: true` of the actions of Playwright and Cypress.",
    rationale:
      "Without `force` the action waits until the element is visible, still and not covered: what a person needs to use it. With `force` the test stays green when a window hides the button and nobody can press it.",
    noncompliantExample: "cy.get('#save').click({ force: true });",
    compliantExample: "cy.get('#save').click();",
    references: [REF.playwrightActionability, REF.cypressActionability],
  }),
  visit(node, ctx) {
    const call = methodCall(node);

    if (!call || !ACTIONS.has(call.name) || !(isCypress(call.object) || usesPlaywright(ctx))) {
      return;
    }

    const options = call.args.at(-1);

    if (options && ts.isObjectLiteralExpression(options) && isTrue(optionOf(options, "force"))) {
      ctx.report(node, "With force the test acts where a user could not; find what covers the element.");
    }
  },
};

/** The checks of Playwright that wait for the page, and so must be awaited. */
const WEB_CHECKS =
  /^(toBe(Attached|Checked|Disabled|Editable|Empty|Enabled|Focused|Hidden|InViewport|Visible)|toContain(Text|Class)|toHave(Accessible\w+|Attribute|Class|Count|CSS|Id|JSProperty|Role|Screenshot|Text|Title|URL|Values?)|toMatchAriaSnapshot|toPass)$/;
const PAGE_ACTIONS = new Set("goto reload click dblclick fill check uncheck hover press selectOption tap".split(" "));

/** Whether a statement only starts something of the browser, without waiting for its end. */
function startsOnly(call: ts.CallExpression, ctx: RuleContext): boolean {
  const names = chainOf(call.expression);
  const last = names.at(-1) ?? "";

  if (usesPlaywright(ctx)) {
    return (names[0] === "expect" && WEB_CHECKS.test(last)) || (names[0] === "page" && PAGE_ACTIONS.has(last));
  }

  const isTestingLibrary = importsFrom(ctx, /^@testing-library\//);
  const isUser = ctx.imports.get(names[0] ?? "")?.module === "@testing-library/user-event";

  return isTestingLibrary && (/^(waitFor(ElementToBeRemoved)?$|find(All)?By[A-Z])/.test(last) || isUser);
}

export const unawaitedAction: Rule = {
  definition: define("unawaited-browser-step", {
    ...SHARED,
    equivalents: {
      eslint: [
        "playwright/missing-playwright-await",
        "testing-library/await-async-queries",
        "testing-library/await-async-utils",
        "testing-library/await-async-events",
      ],
    },
    name: "A test should wait for the end of each step",
    type: "bug",
    severity: "critical",
    effortMinutes: 5,
    description:
      "Reports the actions and the checks of Playwright, and `waitFor`, `findBy…` and `userEvent` of Testing Library, written without `await`.",
    rationale:
      "The test goes on, and often ends, before the step: a check that fails later is lost, and the test is green with a broken page.",
    exceptions:
      "Where the types of the library are known, `typescript:no-floating-promises` already reports the same line, and this rule says nothing.",
    noncompliantExample:
      "import { expect, test } from '@playwright/test';\ntest('saves', async ({ page }) => { expect(page.getByText('Saved')).toBeVisible(); });",
    compliantExample:
      "import { expect, test } from '@playwright/test';\ntest('saves', async ({ page }) => { await expect(page.getByText('Saved')).toBeVisible(); });",
    references: [REF.playwrightAssertions, REF.testingAsync],
  }),
  visit(node, ctx) {
    const call = ts.isExpressionStatement(node) ? skipParens(node.expression) : undefined;
    const isKnown = call && ctx.checker?.getTypeAtLocation(call).getProperty("then") !== undefined;

    if (call && ts.isCallExpression(call) && !isKnown && startsOnly(call, ctx)) {
      ctx.report(node, "The test does not wait for this step; write await before it.");
    }
  },
};

const STATES =
  /^(isVisible|isHidden|isEnabled|isDisabled|isChecked|isEditable|textContent|innerText|inputValue|getAttribute|count|title|url)$/;

/** `expect(await button.isVisible())`: a value read once. */
function readsOnce(node: ts.Node): boolean {
  const isExpect = ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === "expect";
  const [value] = isExpect ? node.arguments : [];
  const read = value && ts.isAwaitExpression(value) ? methodCall(skipParens(value.expression)) : undefined;

  return read !== undefined && STATES.test(read.name);
}

/** `cy.get("a").then(($a) => { expect($a).to.have.text("b"); })`: a callback with checks and nothing else. */
function checksInThen(node: ts.Node): boolean {
  const call = methodCall(node);
  const [callback] = call?.name === "then" && isCypress(call.object) ? call.args : [];
  const isFunction = callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback));
  const isCheck = (e: ts.Node) => ts.isCallExpression(e) && chainOf(e.expression)[0] === "expect";

  if (!isFunction) {
    return false;
  }

  return ts.isBlock(callback.body)
    ? callback.body.statements.length > 0 &&
        callback.body.statements.every((s) => ts.isExpressionStatement(s) && isCheck(s.expression))
    : isCheck(callback.body);
}

export const checkWithoutRetry: Rule = {
  definition: define("check-without-retry", {
    ...SHARED,
    equivalents: { eslint: ["playwright/prefer-web-first-assertions"] },
    name: "A check on a page should wait for the page",
    type: "code-smell",
    severity: "major",
    effortMinutes: 5,
    description:
      "Reports `expect(await locator.isVisible())` and the similar forms of Playwright, and the checks of Cypress written in `.then()`.",
    rationale:
      "They look at the page once, in that instant: if the page is still changing the test fails one time in ten. `await expect(locator).toBeVisible()` and `.should()` try again until the page is as it should be, or the time is over.",
    noncompliantExample:
      "import { expect, test } from '@playwright/test';\ntest('saves', async ({ page }) => { expect(await page.getByText('Saved').isVisible()).toBe(true); });",
    compliantExample:
      "import { expect, test } from '@playwright/test';\ntest('saves', async ({ page }) => { await expect(page.getByText('Saved')).toBeVisible(); });",
    references: [REF.playwrightBest, REF.cypressRetry],
  }),
  visit(node, ctx) {
    if (readsOnce(node) && usesPlaywright(ctx)) {
      ctx.report(
        node,
        "This looks at the page only once; use a check that waits, such as toBeVisible() or toHaveText().",
      );
    } else if (checksInThen(node)) {
      ctx.report(node, "The checks in then() run only once; use should(), which tries again.");
    }
  },
};

export const elementHandle: Rule = {
  definition: define("element-handle", {
    ...SHARED,
    equivalents: { eslint: ["playwright/no-element-handle"] },
    name: "Elements should be found with a locator",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 10,
    description: "Reports `page.$()` and `page.$$()` of Playwright.",
    rationale:
      "They give the element as it is now: if the page draws it again, the test acts on one that is no longer there. A locator looks for the element again at every step, and waits for it. The documentation of Playwright advises against the former.",
    noncompliantExample:
      "import { test } from '@playwright/test';\ntest('saves', async ({ page }) => { const save = await page.$('#save'); });",
    compliantExample:
      "import { test } from '@playwright/test';\ntest('saves', async ({ page }) => { const save = page.locator('#save'); });",
    references: [REF.playwrightHandles],
  }),
  visit(node, ctx) {
    const call = methodCall(node);

    if (call && (call.name === "$" || call.name === "$$") && usesPlaywright(ctx)) {
      ctx.report(node, "Use locator(), which finds the element again at every step.");
    }
  },
};

export const cypressReturnedValue: Rule = {
  definition: define("cypress-returned-value", {
    ...SHARED,
    equivalents: { eslint: ["cypress/no-assigning-return-values"] },
    name: "The value of a Cypress command should not be kept in a variable",
    type: "bug",
    severity: "major",
    effortMinutes: 15,
    description: "Reports variables that receive the result of a command, such as `const row = cy.get('tr')`.",
    rationale:
      "A command does not run where it is written: it joins a queue that starts when the test function has ended. What it returns is the queue, not the element. Use an alias (`.as('row')`) or `.then()`.",
    exceptions: "`cy.stub()`, `cy.spy()` and `cy.now()`, which answer at once, are ignored.",
    noncompliantExample: "const row = cy.get('tr');\nrow.click();",
    compliantExample: "cy.get('tr').as('row');\ncy.get('@row').click();",
    references: [REF.cypressReturned],
  }),
  visit(node, ctx) {
    const value = ts.isVariableDeclaration(node) ? node.initializer : undefined;
    const names = value && ts.isCallExpression(value) ? chainOf(value) : [];

    if (names[0] === "cy" && !/^(stub|spy|now|clock)$/.test(names[1] ?? "")) {
      ctx.report(node, "This is not the element but the queue of the commands; use an alias or then().");
    }
  },
};

export const cypressAsyncTest: Rule = {
  definition: define("cypress-async-test", {
    ...SHARED,
    equivalents: { eslint: ["cypress/no-async-tests"] },
    name: "A Cypress test should not be an async function",
    type: "bug",
    severity: "major",
    effortMinutes: 15,
    description: "Reports tests written as `async` functions that use the commands of Cypress.",
    rationale:
      "The commands of Cypress are not promises and cannot be awaited: they run in their own queue. Mixed with `await` they run in another order than the one written, and the test passes or fails by chance.",
    noncompliantExample: "it('saves', async () => { await load(); cy.get('#save').click(); });",
    compliantExample: "it('saves', () => { cy.wrap(load()); cy.get('#save').click(); });",
    references: [REF.cypressQueue],
  }),
  visit(node, ctx) {
    const test = testCall(node);
    const body = test?.isGroup === false ? test.body : undefined;
    const isAsync = body?.modifiers?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword);

    if (test && body && isAsync && containsNode(body, (n) => ts.isIdentifier(n) && n.text === "cy")) {
      ctx.report(
        test.call.expression,
        "The commands of Cypress do not follow await; use their queue, with then() or wrap().",
      );
    }
  },
};
