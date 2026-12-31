import { describe, expect, it } from "vitest";
import type { FileAnalysis } from "@qualis/plugin-api";
import { RULES } from "../src/rules.js";
import { analyzeSnippet } from "./helpers.js";

const ruleIds = (analysis: FileAnalysis) => analysis.issues.map((i) => i.ruleId);

describe("rule examples", () => {
  const definitions = RULES.map((r) => r.definition);

  it("every rule has authoritative references and documentation", () => {
    expect(definitions.filter((rule) => rule.references.length === 0).map((rule) => rule.id)).toEqual([]);

    expect(
      definitions
        .filter((rule) => rule.references.some((ref) => !ref.url.startsWith("https://")))
        .map((rule) => rule.id),
    ).toEqual([]);

    expect(definitions.filter((rule) => rule.rationale.length <= 40).map((rule) => rule.id)).toEqual([]);
  });

  const noncompliant = definitions.flatMap((d) =>
    d.noncompliantExample ? [[d.id, d.noncompliantExample] as const] : [],
  );
  const compliant = definitions.flatMap((d) => (d.compliantExample ? [[d.id, d.compliantExample] as const] : []));

  it.each(noncompliant)("%s reports its noncompliant example", async (id, example) => {
    expect(ruleIds(await analyzeSnippet(example))).toContain(id);
  });

  it.each(compliant)("%s accepts its compliant example", async (id, example) => {
    expect(ruleIds(await analyzeSnippet(example))).not.toContain(id);
  });
});

describe("specific rule behaviour", () => {
  it("no-certificate-validation-bypass reports an always-true callback passed to a constructor", async () => {
    const code = [
      "class A",
      "{",
      "    void M(Stream s)",
      "    {",
      "        var tls = new SslStream(s, false, (sender, cert, chain, errors) => true);",
      "        var callback = new RemoteCertificateValidationCallback(delegate { return true; });",
      "        var checkedTls = new SslStream(s, false, (sender, cert, chain, errors) => errors == SslPolicyErrors.None);",
      "    }",
      "}",
      "",
    ].join("\n");
    const lines = (await analyzeSnippet(code)).issues
      .filter((i) => i.ruleId === "csharp:no-certificate-validation-bypass")
      .map((i) => i.range.startLine);

    expect(lines).toEqual([5, 6]);
  });

  it("no-insecure-deserializer reports Json.NET type name handling and SimpleTypeResolver", async () => {
    const code = [
      "class A",
      "{",
      "    void M()",
      "    {",
      "        var settings = new JsonSerializerSettings { TypeNameHandling = TypeNameHandling.Auto };",
      "        settings.TypeNameHandling = TypeNameHandling.All;",
      "        settings.TypeNameHandling = TypeNameHandling.None;",
      "        var serializer = new JavaScriptSerializer(new SimpleTypeResolver());",
      "        var plain = new JavaScriptSerializer();",
      "    }",
      "}",
      "",
    ].join("\n");
    const lines = (await analyzeSnippet(code)).issues
      .filter((i) => i.ruleId === "csharp:no-insecure-deserializer")
      .map((i) => i.range.startLine);

    expect(lines).toEqual([5, 6, 8]);
  });

  it("file-too-long reports a file over max lines of code, at its first line", async () => {
    const code = "class A\n{\n    int a;\n    int b;\n}\n";
    const over = await analyzeSnippet(code, { params: { "csharp:file-too-long": { max: 4 } } });
    const under = await analyzeSnippet(code, { params: { "csharp:file-too-long": { max: 5 } } });

    expect(over.issues.filter((i) => i.ruleId === "csharp:file-too-long")).toMatchObject([
      { range: { startLine: 1, startColumn: 1 }, message: "This file has 5 lines of code (max 4). Split it." },
    ]);

    expect(ruleIds(under)).not.toContain("csharp:file-too-long");
  });

  it("todo-comment reports the marker at its line and column, also inside a block comment", async () => {
    const result = await analyzeSnippet(
      "class A\n{\n    /* first line\n       FIXME: second */\n    int a; // HACK\n}\n",
    );
    const ranges = result.issues.filter((i) => i.ruleId === "csharp:todo-comment").map((i) => i.range);

    expect(ranges).toMatchObject([
      { startLine: 4, startColumn: 8, endColumn: 13 },
      { startLine: 5, startColumn: 15, endColumn: 19 },
    ]);
  });

  it("reports blocking on any task the file declares, not only on ...Async calls", async () => {
    const code = `class Worker {
  private readonly Task<int> _warmup;
  public int Get(Task<int> pending, ValueTask<int> value, IResult result) {
    var a = pending.Result;
    pending.Wait();
    var b = pending.GetAwaiter().GetResult();
    var c = _warmup.Result;
    var running = Task.Run(() => 1);
    var d = running.Result;
    var e = value.Result;
    var f = result.Result;
    return a + b + c + d + e + f;
  }
  public async Task<int> Both(Task<int> x, Task<int> y) {
    await Task.WhenAll(x, y);
    return x.Result + y.Result;
  }
}`;
    const lines = (await analyzeSnippet(code)).issues
      .filter((i) => i.ruleId === "csharp:no-blocking-async")
      .map((i) => i.range.startLine);

    expect(lines).toEqual([4, 5, 6, 7, 9, 10]);
  });

  it("finds tasks from local methods, factories, var and this., and requires an await on every path", async () => {
    const code = `class Worker {
  private Task<int> _f;
  Task<int> Compute() => Task.FromResult(1);
  async Task Log(string m) { }
  public async Task<int> Run(bool c, Task<int> t, Task<int> u) {
    var v = Compute();
    var a = v.Result;
    Task.FromResult(1).Wait();
    var b = this._f.Result;
    Task.WaitAll(t, u);
    if (c) { await t; }
    var d = t.Result;
    await Log("x");
    var e = u.Result;
    await u;
    var g = u.Result;
    return a + b + d + e + g;
  }
}`;
    const lines = (await analyzeSnippet(code)).issues
      .filter((i) => i.ruleId === "csharp:no-blocking-async")
      .map((i) => i.range.startLine);

    expect(lines).toEqual([7, 8, 9, 10, 12, 14]);
  });
});

describe("specific behaviour of the other rules", () => {
  it("reports weak hashes as a hotspot to review, as the TypeScript rule does", async () => {
    const result = await analyzeSnippet("class A { void M() { var h = MD5.Create(); } }");

    expect(result.issues.map((i) => i.ruleId)).toContain("csharp:no-weak-hash");
    const rule = RULES.find((r) => r.definition.id === "csharp:no-weak-hash")?.definition;

    expect(rule?.type).toBe("security-hotspot");
  });

  it("classifies SQL by insertion position and resolves file constants", async () => {
    const code = `class Repo {
  const string Published = "published";
  async Task Run(IDbConnection c, string table, string name) {
    await c.QueryAsync<int>($"SELECT id FROM {table} WHERE x = @x", new { x = 1 });
    await c.QueryAsync<int>($"SELECT id FROM t WHERE name = '{name}'");
    await c.QueryAsync<int>($"SELECT id FROM t WHERE status = '{Published}'");
    var cmd = new SqlCommand("SELECT * FROM t WHERE id IN (" + name + ")", conn);
  }
}`;
    const result = await analyzeSnippet(code);
    const found = result.issues.map((i) => `${i.range.startLine}:${i.ruleId}`);

    expect(found).toContain("4:csharp:dynamic-sql-review");
    expect(found).toContain("5:csharp:no-sql-injection");
    expect(found.filter((f) => f.startsWith("6:"))).toEqual([]);
    expect(found).toContain("7:csharp:no-sql-injection");
  });

  it("accepts async void event handlers", async () => {
    const result = await analyzeSnippet(
      "class Form { private async void OnClick(object sender, EventArgs e) { await Task.Delay(1); } }",
    );

    expect(ruleIds(result)).not.toContain("csharp:no-async-void");
  });

  it("only flags throw of the caught variable", async () => {
    const result = await analyzeSnippet(
      "class A { void M() { try { } catch (Exception ex) { var other = new Exception(); throw other; } } }",
    );

    expect(ruleIds(result)).not.toContain("csharp:preserve-stack-on-rethrow");
  });

  it("ignores key names and placeholders in credential rules", async () => {
    const result = await analyzeSnippet(
      'class K { public const string TemporaryPassword = "temporary_password"; string Msg = "use Host=...;Password=...;"; }',
    );

    expect(ruleIds(result)).not.toContain("csharp:no-hardcoded-credentials");
  });

  it("uses the max parameter of function-complexity", async () => {
    const code = "class A { int M(int a) { if (a > 1) return 1; if (a > 2) return 2; return a > 3 ? 3 : 0; } }";
    const strict = await analyzeSnippet(code, { params: { "csharp:function-complexity": { max: 3 } } });

    expect(strict.issues.find((i) => i.ruleId === "csharp:function-complexity")?.message).toContain("is 4 (max 3)");
    expect(ruleIds(await analyzeSnippet(code))).not.toContain("csharp:function-complexity");
  });

  it("reports too many parameters", async () => {
    const result = await analyzeSnippet(
      "class A { void M(int a, int b, int c, int d, int e, int f, int g, int h) { } }",
    );

    expect(ruleIds(result)).toContain("csharp:too-many-parameters");
  });

  it("does not treat prose or XML documentation as commented-out code", async () => {
    const result = await analyzeSnippet(
      "/// <summary>Returns x; see docs.</summary>\n// This method returns the total amount.\nclass A { }\n",
    );

    expect(ruleIds(result)).not.toContain("csharp:commented-out-code");
  });

  it("honours suppression comments", async () => {
    const code =
      "class A {\n  void M() {\n    // qualis-ignore-next-line csharp:no-weak-hash -- legacy checksum\n    var a = MD5.Create();\n    var b = MD5.Create(); // qualis-ignore-line\n    var c = MD5.Create();\n  }\n}\n";
    const result = await analyzeSnippet(code);

    expect(result.issues.filter((i) => i.ruleId === "csharp:no-weak-hash").map((i) => i.range.startLine)).toEqual([6]);
  });
});
