import { describe, expect, it } from "vitest";
import { LineIndex } from "@qualis/plugin-api";
import { readTemplate } from "../src/template.js";
import { analyzeSnippet } from "./helpers.js";

const read = (content: string) => readTemplate(content, new LineIndex(content));

describe("the Ruby code of a template", () => {
  it.each([
    ["<p><%= name %></p>", "       name  ;    "],
    ["<% if a -%>x<% end %>", "   if a   ;    end  ;"],
    ["<%- a -%>", "    a   ;"],
    ["<%%>", "    "],
    ["<%-%>", "    ;"],
    ["<%--%>", "     ;"],
    ["<%== a %>", "raw( a );"],
    ["<%== a -%>", "raw( a ) ;"],
    ["<%== form do |f| %>", "     form do |f|  ;"],
    ["<%% a %><%# b %>", "                "],
    ["é\r\n<%= a %>", " \r\n    a  ;"],
    ["<p><% a", "       "],
    ["", ""],
  ])("%j", (content, expected) => {
    const { ruby } = read(content);

    expect(ruby).toBe(expected);
    expect(ruby).toHaveLength(content.length);
  });

  it("takes the comments of ERB and of HTML, and runs the tags inside the latter", () => {
    const { ruby, comments, tags } = read("<%# one %>\n<!-- two <%= a %>\n-->");

    expect(comments.map((c) => [c.text, c.startLine, c.startColumn, c.endLine, c.endColumn])).toEqual([
      ["<%# one %>", 1, 0, 1, 10],
      ["<!-- two <%= a %>\n-->", 2, 0, 3, 3],
    ]);

    expect(ruby.trim()).toBe("a  ;");
    expect(tags).toBe(1);
  });
});

describe("the measures of a template", () => {
  const template = [
    "<%# The list of the orders %>",
    "<ul>",
    "<% orders.each do |order| %>",
    "  <li><%= order.paid? ? 'paid' : 'open' %></li>",
    "  <%= order.name if order.name # note %>",
    "<% end %>",
    "",
    "</ul> <!-- ---- -->",
  ].join("\n");

  it("has lines, tags and decisions, and nothing to cover", async () => {
    const analysis = await analyzeSnippet(template, { path: "index.html.erb" });

    expect(analysis).toMatchObject({
      measures: { lines: 8, ncloc: 6, commentLines: 2, functions: 0, classes: 0, statements: 4, complexity: 2 },
      codeLines: [2, 3, 4, 5, 6, 8],
      executableLines: [],
      diagnostics: [],
    });

    expect(analysis.measures.cognitiveComplexity).toBe(4);
    expect(analysis.functions).toBeUndefined();
  });

  it("honours the suppressions written in its comments", async () => {
    const code =
      "<%# qualis-ignore-next-line ruby:rails-no-unescaped-output -- built by us %>\n<%= raw a %>\n<%= raw b %>";
    const { issues } = await analyzeSnippet(code, { path: "a.html.erb" });

    expect(issues.map((i) => [i.ruleId, i.range.startLine, i.range.startColumn])).toEqual([
      ["ruby:rails-no-unescaped-output", 3, 5],
    ]);
  });
});
