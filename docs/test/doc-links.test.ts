import { describe, expect, it } from "vitest";
import { DocLinks } from "../lib/doc-links.ts";

describe("DocLinks", () => {
  it("writes relative .html links on the website", () => {
    const links = new DocLinks("site", "rules/typescript/no-eval");

    expect(links.page("configuration")).toBe("../../configuration.html");
    expect(links.href({ page: "rules/index", hash: "x" })).toBe("../../rules/index.html#x");
    expect(links.href({ hash: "here" })).toBe("#here");
    expect(links.href({ url: "https://example.com" })).toBe("https://example.com");
    expect(links.asset("assets/app.js")).toBe("../../assets/app.js");
    expect(new DocLinks("site", "index").page("cli")).toBe("cli.html");
  });

  it("writes /docs paths in the UI, the introduction at /docs", () => {
    const links = new DocLinks("app", "rules/typescript/no-eval");

    expect(links.page("index")).toBe("/docs");
    expect(links.href({ page: "configuration", hash: "rules" })).toBe("/docs/configuration#rules");

    expect(new DocLinks("app", "configuration", "https://x.github.io/q/").href({ file: "schemas/a.json" })).toBe(
      "https://x.github.io/q/schemas/a.json",
    );

    expect(new DocLinks("site", "rules/index").href({ file: "schemas/a.json" })).toBe("../schemas/a.json");
  });

  it("has a folder for each language of the website but English", () => {
    const links = new DocLinks("site", "rules/typescript/no-eval", "", "it");

    expect(links.page("configuration")).toBe("../../configuration.html");
    expect(links.asset("assets/client.js")).toBe("../../../assets/client.js");
    expect(links.inLanguage("en", "usage")).toBe("../../../usage.html");
    expect(links.inLanguage("de", "usage")).toBe("../../../de/usage.html");
    expect(new DocLinks("site", "index").inLanguage("de", "index")).toBe("de/index.html");
    expect(new DocLinks("app", "index").inLanguage("de", "index")).toBeNull();
  });
});
