import { describe, expect, it } from "vitest";
import { MARKUP } from "../src/razor.js";
import { analyzeSnippet, linesOf } from "./helpers.js";

const PAGE = "Index.cshtml";

describe("Razor pages", () => {
  it("image-without-text reads the attributes around the code", async () => {
    const page = [
      '<img src="@Url.Content("~/a.png")">',
      '@if (a < b && c == ")") { <img src="b.png" /> }',
      '<img src="c.png" alt="@Model.Lines[0].Name">',
      '<img src="d.png" @(wide ? "class=x" : "")><img src="e.png" @attributes="Rest">',
      "@* <img> *@<!-- <img> -->",
      "@code { string a = \"<img>\"; char b = '{'; }",
      '<p>a@b.example @@c <img src="f.png"></p>',
      "<MudImg /> <img alt=''>",
    ];

    expect(await linesOf("image-without-text", page.join("\n"), PAGE)).toEqual([1, 2, 7]);
  });

  it("field-without-label knows the tag helpers and the helpers of MVC", async () => {
    const page = [
      '<input asp-for="Age">',
      '<label asp-for="Email"></label><input asp-for="Email">',
      '@Html.LabelFor(m => m.Address.City) <input id="Address_City">',
      '@Html.Label("Zip") <input id="Zip"><label>Name <input name="a"></label>',
      '<input id="@id"><input type="hidden" name="b">',
      '<select @bind="size"></select>',
    ];

    expect(await linesOf("field-without-label", page.join("\n"), PAGE)).toEqual([1, 6]);
  });

  it("click-without-keyboard reads the events of Blazor", async () => {
    const page = [
      '<div @onclick="() => Save(1)">a</div>',
      '<div @onclick="Save" @onkeydown="Save">b</div>',
      '<div @onclick:stopPropagation="true" @onkeydown="Save">c</div>',
      '<button @onclick="@(() => Save("a"))">d</button>',
      '<a href="@Url.Action("Index")">e</a>',
    ];

    expect(await linesOf("click-without-keyboard", page.join("\n"), "Shop.razor")).toEqual([1]);
  });

  it("measures the lines, the comments and the decisions", async () => {
    const page = ["@model Order", "@* one", "two *@", "", "@if (a) {", "  <b>@Model.Name</b>", "}"];
    const { measures, codeLines, executableLines, diagnostics } = await analyzeSnippet(page.join("\n"), { path: PAGE });

    expect(measures).toMatchObject({ lines: 7, ncloc: 4, commentLines: 2, complexity: 1, statements: 3 });

    expect({ codeLines, executableLines, diagnostics }).toEqual({
      codeLines: [1, 5, 6, 7],
      executableLines: [],
      diagnostics: [],
    });
  });

  it("obeys the comments that silence a rule, and survives code that is never closed", async () => {
    const page = '@* qualis-ignore-next-line csharp:image-without-text *@\n<img src="a.png">\n@(a\n<img src="b.png">';

    expect(await linesOf("image-without-text", page, PAGE)).toEqual([]);
    expect(await linesOf("image-without-text", '@functions { "a', PAGE)).toEqual([]);
  });

  it.each(MARKUP.map(({ definition }) => [definition.id, definition] as const))(
    "%s follows its examples",
    async (id, { noncompliantExample = "", compliantExample = "" }) => {
      const rule = id.replace("csharp:", "");

      expect(await linesOf(rule, noncompliantExample, PAGE)).not.toEqual([]);
      expect(await linesOf(rule, compliantExample, PAGE)).toEqual([]);
    },
  );
});
