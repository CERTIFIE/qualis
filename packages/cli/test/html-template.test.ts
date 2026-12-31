import { describe, expect, it } from "vitest";
import { HtmlTemplate, type TemplateData } from "../src/evidence/html-template.js";

const render = (source: string, data: TemplateData) => HtmlTemplate.parse(source).render(data);

describe("HtmlTemplate", () => {
  it("escapes every value", () => {
    expect(render('<b title="{{v}}">{{v}}</b>', { v: `<script>"'&` })).toBe(
      '<b title="&lt;script&gt;&quot;&#39;&amp;">&lt;script&gt;&quot;&#39;&amp;</b>',
    );
  });

  it("does not expand tags that come from the data", () => {
    expect(render("{{v}}", { v: "{{secret}}", secret: "x" })).toBe("{{secret}}");
  });

  it("shows control and direction characters instead of writing them", () => {
    const text = render("{{v}}", { v: "a\u202Eb\u001B[31m" });

    expect(text).not.toContain("\u202E");
    expect(text).not.toContain("\u001B");
  });

  it("repeats a section for each item, which sees the outer data too", () => {
    expect(render("{{#list}}{{name}}{{sep}}{{/list}}", { sep: ";", list: [{ name: "a" }, { name: "b" }] })).toBe(
      "a;b;",
    );
  });

  it.each([
    [null, "no"],
    [false, "no"],
    [0, "no"],
    ["", "no"],
    [[], "no"],
    [true, "yes"],
    ["x", "yes"],
    [{ a: 1 }, "yes"],
  ])("shows a section or its opposite: %j gives %s", (v, expected) => {
    expect(render("{{#v}}yes{{/v}}{{^v}}no{{/v}}", { v })).toBe(expected);
  });

  it("reads nested data, and writes nothing for a null", () => {
    expect(render("{{a.b}}[{{a.c}}]", { a: { b: 1, c: null } })).toBe("1[]");
  });

  it.each(["{{missing}}", "{{a.missing}}", "{{a.b.c}}", "{{toString}}", "{{#missing}}{{/missing}}"])(
    "refuses an unknown field: %s",
    (source) => {
      expect(() => render(source, { a: { b: 1 } })).toThrow("unknown field");
    },
  );

  it("refuses sections that are not closed, or closed in the wrong order", () => {
    expect(() => HtmlTemplate.parse("{{#a}}")).toThrow('"a" is not closed');
    expect(() => HtmlTemplate.parse("{{/a}}")).toThrow("{{/a}}");
    expect(() => HtmlTemplate.parse("{{#a}}{{#b}}{{/a}}{{/b}}")).toThrow("{{/a}}");
  });
});
