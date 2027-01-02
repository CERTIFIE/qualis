import { describe, expect, it } from "vitest";
import { inLines, linesOf } from "./helpers.js";

const PLAYWRIGHT = "import { expect, test } from '@playwright/test';";
const LIBRARY =
  "import { screen, waitFor } from '@testing-library/dom'; import userEvent from '@testing-library/user-event';";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "fixed-wait-in-test",
    [1, 2],
    [
      "page.waitForTimeout(100);",
      "cy.get('a').wait(500);",
      "cy.wait('@save'); cy.wait(time); queue.wait(100); wait(1);",
    ],
  ],
  [
    "network-idle-wait",
    [1, 2],
    [
      "await page.waitForLoadState('networkidle');",
      "await page.goto('/', { waitUntil: 'networkidle' });",
      "await page.goto('/', { waitUntil: 'load' }); await page.waitForLoadState();",
    ],
  ],
  [
    "debug-command-in-test",
    [1, 2, 3, 4],
    [
      "await page.pause();",
      "cy.debug(); ",
      "screen.debug();",
      "screen.logTestingPlaygroundURL();",
      "video.pause(); logger.debug(); debug();",
    ],
  ],
  [
    "forced-action",
    [2, 3],
    [
      PLAYWRIGHT,
      "await button.click({ force: true });",
      "cy.get('a').type('b', { force: true });",
      "await button.click({ force: false }); await button.click(); rmSync(a, { force: true }); await a.fill(b);",
    ],
  ],
  ["forced-action", [], ["button.click({ force: true });"]],
  [
    "unawaited-browser-step",
    [2, 3],
    [
      PLAYWRIGHT,
      "expect(page).toHaveURL('/a');",
      "page.getByText('a').click();",
      "await page.goto('/'); expect(1).toBe(1); page.on('dialog', f); const wait = page.click('a');",
      "expect(list).toHaveLength(2); stop;",
    ],
  ],
  [
    "unawaited-browser-step",
    [2, 3, 4],
    [
      LIBRARY,
      "screen.findByText('a');",
      "waitFor(() => { expect(a).toBe(1); });",
      "userEvent.click(button);",
      "await screen.findByText('a'); screen.getByText('a'); f();",
    ],
  ],
  ["unawaited-browser-step", [], ["page.click('a'); findByText('a'); waitFor(f);"]],
  [
    "check-without-retry",
    [2, 3, 4],
    [
      PLAYWRIGHT,
      "expect(await a.textContent()).toBe('b');",
      "cy.get('a').then(($a) => { expect($a).to.have.text('b'); });",
      "cy.get('a').then(($a) => expect($a).to.have.text('b'));",
      "expect(await load()).toBe(1); expect(await a.load()).toBe(1); expect(a.count()).toBe(1);",
      "cy.get('a').then(($a) => { open($a); expect($a).to.exist; }); cy.get('a').then(f); load().then((a) => expect(a).toBe(1));",
      "cy.get('a').then(() => {});",
    ],
  ],
  ["check-without-retry", [], ["expect(await a.count()).toBe(1);"]],
  ["element-handle", [2, 3], [PLAYWRIGHT, "await page.$('a');", "await frame.$$('a');", "$('a'); page.locator('a');"]],
  ["element-handle", [], ["await page.$('a');"]],
  [
    "cypress-returned-value",
    [1],
    [
      "const a = cy.get('a').first();",
      "const b = cy.stub(); const c = get(); const d = cy; let e; const f = cy.spy(a);",
    ],
  ],
  [
    "cypress-async-test",
    [1],
    [
      "it('a', async () => { await load(); cy.get('a'); });",
      "it('b', async () => { await load(); }); it('c', () => { cy.get('a'); });",
      "describe('d', async () => { cy.get('a'); });",
    ],
  ],
  [
    "wrong-query",
    [2, 3, 4, 5],
    [
      LIBRARY,
      "expect(screen.queryByText('a')).toBeInTheDocument();",
      "expect(queryAllByText('a')).not.toBeNull();",
      "expect(screen.getByText('a')).toBeNull();",
      "expect(screen.getByText('a')).not.toBeVisible();",
      "expect(screen.getByText('a')).toBeInTheDocument(); expect(screen.queryByText('a')).toBeNull();",
      "expect(a).toBeNull(); expect(load()).toBeNull(); check(screen.getByText('a')).toBeNull(); a.b.toBeNull();",
    ],
  ],
  ["wrong-query", [], ["expect(screen.getByText('a')).toBeNull();"]],
  [
    "wait-for-query",
    [2, 3, 4],
    [
      LIBRARY,
      "await waitFor(() => getByText('a'));",
      "await waitFor(() => { screen.getAllByText('a'); });",
      "await waitFor(function () { return screen.getByText('a'); });",
      "await waitFor(() => { expect(a).toBe(1); }); await waitFor(f); await waitFor(() => { a(); b(); });",
      "await waitFor(() => {}); await waitFor(() => { if (a) b(); }); await waitFor(() => ready);",
    ],
  ],
  [
    "action-in-wait",
    [2, 3],
    [
      LIBRARY,
      "await waitFor(() => { userEvent.click(a); });",
      "await waitFor(async () => { await user.click(a); });",
      "fireEvent.click(a); await waitFor(() => { expect(user.name).toBe('a'); });",
    ],
  ],
  [
    "query-by-structure",
    [2, 3],
    [
      LIBRARY,
      "container.querySelector('.a');",
      "document.getElementById('a');",
      "row.querySelector('.a'); container.remove(); document.querySelector('[data-slot=card]');",
    ],
  ],
  ["query-by-structure", [], ["document.querySelector('.a');"]],
];

describe("rules about the tests of a page", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await inLines(id, code)).toEqual(reported);
  });

  it("leaves to no-floating-promises the steps whose type is known", async () => {
    const own = "import { expect } from '@playwright/test';\nconst page = { click: async () => 1 };\npage.click();";

    expect(await linesOf("unawaited-browser-step", own)).toEqual([]);
    expect(await linesOf("no-floating-promises", own)).toEqual([3]);
  });
});
