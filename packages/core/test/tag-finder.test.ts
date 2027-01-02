import { describe, expect, it } from "vitest";
import { TagFinder } from "../src/tags/tag-finder.js";

/** What some files, by name, say about their project. */
function find(files: Record<string, string>) {
  const finder = new TagFinder();

  for (const [name, content] of Object.entries(files)) {
    finder.addName(name);
    finder.addContent(name, content);
  }

  return finder.tags();
}

const tags = (files: Record<string, string>) => find(files).tags;
const npm = (dependencies: string[], devDependencies: string[] = []) => ({
  "package.json": JSON.stringify({
    dependencies: Object.fromEntries(dependencies.map((name) => [name, "1"])),
    devDependencies: Object.fromEntries(devDependencies.map((name) => [name, "1"])),
  }),
});
const WEB =
  '<Project Sdk="Microsoft.NET.Sdk.Web"><ItemGroup><PackageReference Include="Npgsql" /></ItemGroup></Project>';

describe("TagFinder", () => {
  it("reads the packages of Node.js, .NET and Ruby", () => {
    expect(tags(npm(["react-dom", "express", "pg"]))).toEqual(["frontend", "backend", "database"]);
    expect(tags(npm(["commander"], ["svelte", "express", "pg"]))).toEqual(["frontend"]);
    expect(tags({ "src/Shop.csproj": WEB })).toEqual(["backend", "database"]);
    expect(tags({ "A.csproj": '<Project Sdk="Microsoft.NET.Sdk.BlazorWebAssembly"></Project>' })).toEqual(["frontend"]);
    expect(tags({ "A.csproj": '<Project Sdk="Microsoft.NET.Sdk"></Project>' })).toEqual([]);

    expect(tags({ "packages.config": '<packages><package id="EntityFramework" version="6" /></packages>' })).toEqual([
      "database",
    ]);

    expect(tags({ Gemfile: 'gem "rails", "~> 8"\n  gem "pg"\n# gem "jquery-rails"\n' })).toEqual([
      "backend",
      "database",
    ]);

    expect(tags({ "package.json": "{", "src/package.json": "null" })).toEqual([]);
  });

  it.each([
    ["frontend", ["a/App.tsx"], ["Views/Home.cshtml"], ["index.html"], ["app/views/orders/show.html.erb"]],
    ["backend", ["app/orders/route.ts"], ["src/pages/api/orders.js"], ["server/api/orders.ts"], ["config.ru"]],
    ["database", ["db/migrate/1_orders.rb"], ["prisma/schema.prisma"], ["Migrations/Orders.cs"], ["orders.sql"]],
    [undefined, ["app/views/layouts/mailer.html.erb"], ["app/views/order_mailer/paid.html.erb"], ["openapi.yaml"]],
  ])("reads the names of the files: %s", (tag, ...names) => {
    for (const [name = ""] of names) {
      expect([name, tags({ [name]: "" })]).toEqual([name, tag === undefined ? [] : [tag]]);
    }
  });

  it("sees a server that uses no package", () => {
    expect(tags({ "a.mjs": 'import { createServer } from "node:http";\ncreateServer(answer).listen(80);' })).toEqual([
      "backend",
    ]);

    expect(tags({ "a.mjs": 'import { createServer } from "vite";\ncreateServer();' })).toEqual([]);
    expect(tags({ "a.ts": "Bun.serve({ fetch });" })).toEqual(["backend"]);
  });

  it.each([
    ["the key of the caller", "a.ts", 'const key = req.headers["x-api-key"];'],
    ["the key of the caller in .NET", "A.cs", 'Request.Headers.TryGetValue("X-Api-Key", out var key);'],
    ["the key of the caller in Ruby", "a.rb", 'key = request.headers["X-Api-Key"]'],
    ["the pages of every site", "a.ts", "app.use(cors());"],
    ["the pages of every site, with the header", "a.ts", 'res.setHeader("Access-Control-Allow-Origin", "*");'],
    ["the pages of every site in .NET", "A.cs", "policy.AllowAnyOrigin();"],
    ["the pages of every site in Ruby", "a.rb", '  origins "*"'],
    ["a webhook", "a.ts", 'router.post("/webhooks/payments", receive);'],
    ["a webhook in Rails", "config/routes.rb", 'post "/webhooks/payments", to: "payments#paid"'],
  ])("adds api to a server that accepts %s", (_, name, code) => {
    expect(tags({ ...npm(["express"]), [name]: code })).toEqual(["backend", "api"]);
    expect(tags({ [name]: code })).toEqual([]);
  });

  it("does not add api to a server that only its own pages call", () => {
    const codes = [
      'request.headers["x-api-key"] = key;',
      'fetch(url, { headers: { "x-api-key": key } });',
      'client.post("https://example.com/webhooks/a", body);',
      '// app.use(cors());\napp.use(cors({ origin: "https://shop.example.com" }));',
      'router.get("/api/v1/orders", list);',
      `const example = 'app.use(cors()); res.setHeader("Access-Control-Allow-Origin", "*");';`,
    ];

    for (const code of codes) {
      expect([code, tags({ ...npm(["express"]), "a.ts": code })]).toEqual([code, ["backend"]]);
    }

    expect(tags({ ...npm(["express"]), "openapi.yaml": "" })).toEqual(["backend"]);
  });

  it("adds api to a server that describes its functions and gives them a version", () => {
    const files = { ...npm(["express"]), "docs/openapi.yaml": "", "a.ts": 'router.get("/api/v1/orders", list);' };

    expect(find(files)).toEqual({
      tags: ["backend", "api"],
      files: { backend: "package.json", api: "docs/openapi.yaml" },
    });

    expect(tags({ Gemfile: 'gem "grape"\ngem "doorkeeper"\n' })).toEqual(["backend", "api"]);
  });
});
