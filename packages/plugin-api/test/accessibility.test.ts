import { describe, expect, it } from "vitest";
import { Accessibility, LineIndex, Markup, MARKUP_RULES, type MarkupRuleId } from "../src/index.js";

const RULES = Object.keys(MARKUP_RULES) as MarkupRuleId[];

/** The lines of a page a rule reports. */
function reported(rule: MarkupRuleId, page: string): number[] {
  return new Accessibility(Markup.read(page, new LineIndex(page)))
    .problems(rule)
    .map(({ element }) => element.range.startLine);
}

/** A rule, the lines it reports and the lines of the page. */
const CASES: [rule: MarkupRuleId, lines: number[], page: string[]][] = [
  [
    "image-without-text",
    [1, 2, 3],
    [
      "<img src=a.png>",
      "<IMG src=\"a.png\" data-a='>' />".toLowerCase(),
      '<input type="image" src="a.png">',
      '<img alt=""><img alt><img aria-label="a"><img role="presentation"><img aria-hidden="true">',
      `<img ${Markup.HIDDEN}><Img><x-img><input type="text"><!-- <img> --><script>"<img>"</script>`,
    ],
  ],
  [
    "field-without-label",
    [1, 2, 3, 4],
    [
      '<input name="a">',
      '<select id="b"></select>',
      '<textarea placeholder="c"></textarea>',
      '<label>d</label><input aria-label="">',
      '<label>e <input></label><label for="f">f</label><input id="f">',
      '<input type="hidden"><input type="Submit"><input title="g"><input aria-labelledby="h">',
      `<input type="${Markup.HIDDEN}"><input id="${Markup.HIDDEN}"><FormLabel><input></FormLabel>`,
      '<label asp-for="Name" for="Name"></label><input asp-for="Name">',
    ],
  ],
  [
    "click-without-keyboard",
    [1, 2, 3],
    [
      '<div onclick="a()">a</div>',
      '<span @onclick="A" class="b">b</span>',
      '<li role="button" tabindex="0" onclick="c()"></li>',
      '<div role="button" tabindex="0" onclick="d()" onkeydown="d()"></div><button onclick="e()"></button>',
      '<div role="presentation" onclick="f()"></div><x-item onclick="g()"></x-item><div></div>',
    ],
  ],
  [
    "unknown-aria",
    [1, 2, 3],
    [
      '<div aria-labeledby="a"></div>',
      '<div role="buton"></div>',
      '<div role="none presentaton"></div>',
      `<div role="button doc-tip" aria-label="a"></div><div role="${Markup.HIDDEN}"></div><div role=""></div>`,
    ],
  ],
  [
    "link-without-target",
    [1, 2, 3, 4],
    [
      '<a href="#">a</a>',
      '<a href="">b</a>',
      '<a href="javascript:void(0)">c</a>',
      '<a onclick="d()">d</a>',
      `<a href="#top"></a><a id="e"></a><a href="${Markup.HIDDEN}"></a><a asp-action="F" onclick="f()"></a>`,
    ],
  ],
  [
    "opener-link",
    [1],
    [
      '<a href="/a" target="_blank" rel="external opener">a</a>',
      '<a href="/b" target="_blank" rel="noopener">b</a><a href="/c" target="_blank">c</a>',
    ],
  ],
];

describe("the accessibility rules", () => {
  it.each(CASES)("%s reports the lines it should", (rule, lines, page) => {
    expect([...new Set(reported(rule, page.join("\n")))]).toEqual(lines);
  });

  it.each(RULES)("%s follows its examples", (rule) => {
    const { noncompliantExample, compliantExample } = MARKUP_RULES[rule];

    expect(reported(rule, noncompliantExample)).toEqual([1]);
    expect(reported(rule, compliantExample)).toEqual([]);
  });

  it("reads a page that stops in the middle", () => {
    const page = '<div title="a\n<!-- b';

    expect(Markup.read(page, new LineIndex(page)).map((e) => e.name)).toEqual(["div"]);
    expect(Markup.hide("a b\nc")).toBe(`${Markup.HIDDEN.repeat(3)}\n${Markup.HIDDEN}`);
  });
});
