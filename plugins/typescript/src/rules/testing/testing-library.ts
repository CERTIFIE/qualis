// Tests written with Testing Library.
import ts from "typescript";
import type { RuleDefinition } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { containsNode, methodCall } from "../values.js";
import { chainOf } from "./calls.js";

const usesTestingLibrary = (ctx: RuleContext) =>
  [...ctx.imports.values()].some(({ module }) => module.startsWith("@testing-library/"));

const SHARED: Pick<RuleDefinition, "scope" | "tags"> = { scope: "test", tags: ["tests", "testing-library"] };

const PRESENT = /^(toBeInTheDocument|toBeTruthy|toBeDefined|toBeVisible)$/;
const ABSENT = /^(toBeNull|toBeFalsy|toBeUndefined)$/;

/** The query and the matcher of `expect(screen.queryByText("a")).not.toBeNull()`. */
function presenceCheck(node: ts.Node): { query: string; expectsIt: boolean } | undefined {
  const call = methodCall(node);

  if (!call || (!PRESENT.test(call.name) && !ABSENT.test(call.name))) {
    return undefined;
  }

  const isNegated = ts.isPropertyAccessExpression(call.object) && call.object.name.text === "not";
  const start = isNegated && ts.isPropertyAccessExpression(call.object) ? call.object.expression : call.object;
  const [value] = ts.isCallExpression(start) && start.expression.getText() === "expect" ? start.arguments : [];
  const query = value && ts.isCallExpression(value) ? chainOf(value).at(-1) : undefined;

  return query === undefined ? undefined : { query, expectsIt: PRESENT.test(call.name) !== isNegated };
}

export const wrongQuery: Rule = {
  definition: define("wrong-query", {
    ...SHARED,
    equivalents: { eslint: ["testing-library/prefer-presence-queries"] },
    name: "The query should match what the test expects",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 2,
    description:
      "Reports `queryBy…` used to check that an element is there, and `getBy…` used to check that it is not.",
    rationale:
      "`getBy…` stops the test when it finds nothing: to say that an element is absent it can only fail. `queryBy…` answers `null`, and the message of the failure does not show the page; with `getBy…` it does.",
    noncompliantExample:
      "import { screen } from '@testing-library/dom';\nit('closes', () => { expect(screen.getByRole('dialog')).not.toBeInTheDocument(); });",
    compliantExample:
      "import { screen } from '@testing-library/dom';\nit('closes', () => { expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); });",
    references: [REF.testingQueries, REF.testingGone],
  }),
  visit(node, ctx) {
    const check = presenceCheck(node);

    if (!check || !usesTestingLibrary(ctx)) {
      return;
    }

    if (check.expectsIt && /^query(All)?By[A-Z]/.test(check.query)) {
      ctx.report(node, "Use getBy…, which shows the page when the element is not there.");
    } else if (!check.expectsIt && /^get(All)?By[A-Z]/.test(check.query)) {
      ctx.report(node, "getBy… stops the test when the element is absent; use queryBy….");
    }
  },
};

/** What `waitFor` runs again and again. */
function waitedCallback(node: ts.Node): ts.ArrowFunction | ts.FunctionExpression | undefined {
  const isWait = ts.isCallExpression(node) && chainOf(node.expression).at(-1) === "waitFor";
  const [callback] = isWait ? node.arguments : [];

  return callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback)) ? callback : undefined;
}

/** The only expression of a function. */
function onlyExpression({ body }: ts.ArrowFunction | ts.FunctionExpression): ts.Expression | undefined {
  if (!ts.isBlock(body)) {
    return body;
  }

  const [only, ...others] = body.statements;

  if (!only || others.length > 0) {
    return undefined;
  }

  return ts.isExpressionStatement(only) || ts.isReturnStatement(only) ? only.expression : undefined;
}

export const waitForQuery: Rule = {
  definition: define("wait-for-query", {
    ...SHARED,
    equivalents: { eslint: ["testing-library/prefer-find-by"] },
    name: "An element that appears later should be found with findBy",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 2,
    description: "Reports `waitFor()` that runs only a `getBy…` query.",
    rationale: "`findBy…` does the same in one call, gives back the element and says more when it does not find it.",
    noncompliantExample:
      "import { screen, waitFor } from '@testing-library/dom';\nit('loads', async () => { await waitFor(() => screen.getByText('Ready')); });",
    compliantExample:
      "import { screen } from '@testing-library/dom';\nit('loads', async () => { await screen.findByText('Ready'); });",
    references: [REF.testingAsync],
  }),
  visit(node, ctx) {
    const callback = waitedCallback(node);
    const only = callback && usesTestingLibrary(ctx) ? onlyExpression(callback) : undefined;

    if (only && ts.isCallExpression(only) && /^get(All)?By[A-Z]/.test(chainOf(only).at(-1) ?? "")) {
      ctx.report(node, "Use findBy…, which waits for the element and gives it back.");
    }
  },
};

/** What a user does on the page. */
const isAction = (node: ts.Node, ctx: RuleContext) => {
  const [base = ""] = ts.isCallExpression(node) ? chainOf(node.expression) : [];

  return /^(fireEvent|user)$/.test(base) || ctx.imports.get(base)?.module === "@testing-library/user-event";
};

export const actionInWait: Rule = {
  definition: define("action-in-wait", {
    ...SHARED,
    equivalents: { eslint: ["testing-library/no-wait-for-side-effects"] },
    name: "waitFor() should only check",
    type: "bug",
    severity: "major",
    effortMinutes: 5,
    description: "Reports `fireEvent` and `userEvent` used inside `waitFor()`.",
    rationale:
      "`waitFor()` runs its function again every time the page changes, until it no longer fails: the click is made an unknown number of times. Act first, and then wait for the result.",
    noncompliantExample:
      "import { fireEvent, screen, waitFor } from '@testing-library/dom';\nit('saves', async () => { await waitFor(() => { fireEvent.click(button); expect(save).toBeCalled(); }); });",
    compliantExample:
      "import { fireEvent, screen, waitFor } from '@testing-library/dom';\nit('saves', async () => { fireEvent.click(button); await waitFor(() => { expect(save).toBeCalled(); }); });",
    references: [REF.testingAsync],
  }),
  visit(node, ctx) {
    const callback = waitedCallback(node);

    if (callback && usesTestingLibrary(ctx) && containsNode(callback.body, (n) => isAction(n, ctx))) {
      ctx.report(node, "waitFor() runs this many times; act before it, and wait only for the result.");
    }
  },
};

const SELECTORS = /^(querySelector(All)?|getElementsBy(ClassName|TagName)|getElementById)$/;

export const queryByStructure: Rule = {
  definition: define("query-by-structure", {
    ...SHARED,
    equivalents: { eslint: ["testing-library/no-container", "testing-library/no-node-access"] },
    name: "A test should find the elements as a user does",
    type: "code-smell",
    severity: "minor",
    effortMinutes: 10,
    description: "Reports `container.querySelector()` and the similar methods in tests that use Testing Library.",
    rationale:
      "Nobody sees classes and ids: the test breaks when the markup changes and the page still works, and stays green when a button has lost its name. Look for the role, the label or the text; where there is none, use `getByTestId()`.",
    noncompliantExample:
      "import { render } from '@testing-library/react';\nit('saves', () => { const { container } = render(page); container.querySelector('.save'); });",
    compliantExample:
      "import { render, screen } from '@testing-library/react';\nit('saves', () => { render(page); screen.getByRole('button', { name: 'Save' }); });",
    exceptions:
      "Selectors with a `data-` attribute are ignored: like `getByTestId()`, they do not depend on the markup.",
    references: [REF.testingManual],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const isSelector =
      call !== undefined && SELECTORS.test(call.name) && !/\[data-/.test(call.args[0]?.getText() ?? "");
    const owner = isSelector ? (chainOf(call.object).at(-1) ?? "") : "";

    if (/container|baseElement|^document$/.test(owner) && usesTestingLibrary(ctx)) {
      ctx.report(node, "A user does not see the structure of the page; look for the role, the label or the text.");
    }
  },
};
