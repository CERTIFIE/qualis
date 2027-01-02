import { describe, expect, it } from "vitest";
import { inLines } from "./helpers.js";

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "focused-test",
    [1, 2, 3, 4, 5],
    [
      "it.only('a', f);",
      "describe.only('b', () => {});",
      "fit('c', f);",
      "test.only.each([1])('d %s', f);",
      "test('e', { only: true }, f);",
      "it('f', f); list.only('g'); test('h', { only: false }, f);",
    ],
  ],
  [
    "skipped-test",
    [1, 2, 3, 4],
    [
      "it.skip('a', f);",
      "xdescribe('b', () => {});",
      "test.describe.skip('c', () => {});",
      "test('d', { skip: 'slow' }, f);",
      "test.skip(isWindows); it.todo('e'); it.skipIf(a)('f', f); it('g', f);",
    ],
  ],
  [
    "test-without-check",
    [3, 4, 5],
    [
      "import { run } from './helpers.js'; import { start } from '../src/start.js';",
      "function same(a) { expect(a).toBe(1); } const twice = (a) => { same(a); };",
      "it('a', () => { start(); });",
      "it.each([1])('b', async () => { await start(); });",
      "test('c', function () {});",
      "it('d', () => { expect(start()).toBe(1); }); it('e', () => { twice(1); }); it('f', async () => { await run(); });",
      "it('does not throw', () => { start(); }); it.todo('g'); it('h', start); describe('i', () => {});",
      "it('j', () => { assert.equal(1, 1); }); it('k', () => { cy.visit('/'); }); it('l', () => { screen.getByText('a'); });",
    ],
  ],
  [
    "unfinished-check",
    [1, 2, 3],
    [
      "expect(a);",
      "expect(a).toBe;",
      "async function f() { await expect(a).resolves; }",
      "expect(a).toBe(1); expect(a).to.be.true; expect.assertions(1); check(expect(a)); a.toBe;",
    ],
  ],
  [
    "duplicate-test-name",
    [2, 4],
    [
      "it('a', f); it(`b`, f);",
      "test('b', f);",
      "describe('c', () => { it('a', f); it('d', f);",
      "  it('d', f); it(`e ${f}`, f); it(`e ${f}`, f); });",
      "describe('c', () => { it('a', f); }); f('a'); f('a');",
    ],
  ],
];

describe("the rules for tests", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await inLines(id, code))]).toEqual(reported);
  });
});
