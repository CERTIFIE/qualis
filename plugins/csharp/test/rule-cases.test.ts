import { describe, expect, it } from "vitest";
import { analyzeSnippet } from "./helpers.js";

/** The lines on which a rule reports a snippet. */
async function linesOf(id: string, code: string): Promise<number[]> {
  const { issues } = await analyzeSnippet(code);

  return issues.filter((i) => i.ruleId === `csharp:${id}`).map((i) => i.range.startLine);
}

/** The lines on which a rule reports a list of statements, numbered from 1. */
const inMethod = async (id: string, statements: string[], signature = "void M()") =>
  (await linesOf(id, `class A { ${signature} {\n${statements.join("\n")}\n} }`)).map((line) => line - 1);

describe("SQL built from expressions", () => {
  it("resolves the constant text an expression can only produce", async () => {
    const lines = await inMethod("no-sql-injection", [
      `new SqlCommand($"SELECT a FROM t WHERE x = '{nameof(M)}'");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = {(big ? 10 : 5)}");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = '{$"{1}"}'");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = {true}" + " AND b = " + 2.5);`,
      `new SqlCommand($"SELECT a FROM t WHERE x = {(big ? 10 : size)}");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = {Limits.Max}");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = {limits.Max}");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = '{$"{name}"}'");`,
      `new SqlCommand($"SELECT a FROM t WHERE x = '{("a" + "b")}'");`,
      `const int Max = 3;`,
    ]);

    expect(lines).toEqual([5, 7, 8, 9]);
  });

  it("reads plain, verbatim and interpolated strings", async () => {
    const lines = await inMethod("no-sql-injection", [
      `new SqlCommand(@"SELECT ""a"" FROM t WHERE x = " + name);`,
      `new SqlCommand("SELECT a FROM t\\nWHERE x = " + name);`,
      `new SqlCommand($"SELECT a FROM t WHERE x = '{name,10:N2}'");`,
    ]);

    expect(lines).toEqual([1, 2, 3]);
  });

  it("reads raw strings, on one line and on more, with and without interpolation", async () => {
    const statements = [
      `new SqlCommand("""SELECT "a" FROM t WHERE x = """ + name);`,
      `new SqlCommand("""SELECT a FROM t WHERE x = """ + 5);`,
      `new SqlCommand($"""SELECT a FROM t WHERE x = '{name}'""");`,
      `new SqlCommand($$"""SELECT a FROM t WHERE x = '{{name}}' AND y = '{0}'""");`,
      `connection.Query("""`,
      `    SELECT a`,
      `    FROM t WHERE x =`,
      `    """ + name);`,
      `connection.Query("""`,
      `    a label =`,
      `    """ + name);`,
    ];

    expect(await inMethod("no-sql-injection", statements)).toEqual([1, 3, 4, 5]);
    expect(await inMethod("dynamic-sql-review", [`new SqlCommand("""DROP TABLE """ + name);`])).toEqual([1]);
  });

  it("looks at the text given to commands, raw SQL methods and Dapper queries only", async () => {
    const statements = [
      `cmd.CommandText = "SELECT a FROM t WHERE x = " + name;`,
      `cmd.Title = "SELECT a FROM t WHERE x = " + name;`,
      `db.Orders.FromSqlRaw("SELECT a FROM t WHERE x = " + name);`,
      `c.Query("SELECT a FROM t WHERE x = " + name);`,
      `c.Query("name = " + name);`,
      `c.Query(name + " x = " + name);`,
      `c.Query();`,
      `Query<global::A.B>("SELECT a FROM t WHERE x = " + name);`,
      `new Other("SELECT a FROM t WHERE x = " + name);`,
      `new SqlCommand();`,
    ];

    expect(await inMethod("no-sql-injection", statements)).toEqual([1, 3, 4, 8]);
  });

  it("calls identifiers and fragments dynamic SQL to review", async () => {
    const statements = [
      `new SqlCommand("SELECT a FROM " + table + " ORDER BY " + column);`,
      `new SqlCommand("SELECT a FROM " + table + " WHERE x = " + name);`,
      `new SqlCommand("SELECT a" + " FROM t");`,
      `new SqlCommand(sql);`,
    ];

    expect(await inMethod("dynamic-sql-review", statements)).toEqual([1]);
    expect(await inMethod("no-sql-injection", statements)).toEqual([2]);
  });
});

describe("cryptography", () => {
  it("reports the classes of weak hashes and ciphers, however their name is written", async () => {
    const statements = [
      `new SHA1Managed();`,
      `System.Security.Cryptography.MD5.HashData(b);`,
      `new System.Security.Cryptography.MD5CryptoServiceProvider();`,
      `MD5.Other();`,
      `new SHA256Managed();`,
    ];

    expect(await inMethod("no-weak-hash", statements)).toEqual([1, 2, 3]);
  });

  it("reports weak ciphers and unsafe modes", async () => {
    const statements = [
      `DES.Create();`,
      `new RC2CryptoServiceProvider();`,
      `aes.Mode = CipherMode.CFB;`,
      `aes.Mode = CipherMode.CBC;`,
      `Aes.Create();`,
      `new AesGcm(key, 16);`,
    ];

    expect(await inMethod("no-weak-cipher", statements)).toEqual([1, 2, 3]);
  });
});

describe("security rules", () => {
  it("recognises the callbacks that accept every certificate", async () => {
    const statements = [
      `h.ServerCertificateCustomValidationCallback = (a, b, c, d) => (true);`,
      `h.ServerCertificateCustomValidationCallback = (a, b, c, d) => { /* any */ return true; };`,
      `h.ServerCertificateCustomValidationCallback = HttpClientHandler.DangerousAcceptAnyServerCertificateValidator;`,
      `h.ServerCertificateCustomValidationCallback = (a, b, c, d) => { Log(a); return true; };`,
      `h.ServerCertificateCustomValidationCallback = Check;`,
      `h.ServerCertificateCustomValidationCallback = (a, b, c, d) => d == null;`,
      `new Other((a, b, c, d) => true);`,
    ];

    expect(await inMethod("no-certificate-validation-bypass", statements)).toEqual([1, 2, 3]);
  });

  it("reports credentials given to variables, properties, fields and named arguments", async () => {
    const code = [
      `class A {`,
      `  string Password { get; } = "hunter22";`,
      `  int Count => 1;`,
      `  void M() {`,
      `    this.clientSecret = "s3cret!!";`,
      `    Login(user: "bob", password: "hunter22");`,
      `    string password = "<password>", pwd = "abc", secret = "two words", apiKey = Read();`,
      `    var url = "Server=x;Pwd=;";`,
      `    var other = "Server=x;Pwd=hunter22;";`,
      `    password += "hunter22";`,
      `  }`,
      `}`,
    ].join("\n");

    expect(await linesOf("no-hardcoded-credentials", code)).toEqual([2, 5, 6, 9]);
  });

  it("reports the credential a property with an expression body returns", async () => {
    const code = [
      `class A {`,
      `  string Password => "hunter22";`,
      `  string ApiKey => ("""k3y-1234""");`,
      `  string Secret => config["Secret"];`,
      `  string AccessToken => "<token>";`,
      `  string Name => "hunter22";`,
      `}`,
    ].join("\n");
    const { issues } = await analyzeSnippet(code);
    const found = issues.filter((i) => i.ruleId === "csharp:no-hardcoded-credentials");

    // The issue is on the text, not on the arrow.
    expect(found.map((i) => [i.range.startLine, i.range.startColumn])).toEqual([
      [2, 22],
      [3, 20],
    ]);
  });

  it("reports credentials in raw strings", async () => {
    const lines = await inMethod("no-hardcoded-credentials", [
      `var password = """hunter2!""";`,
      `var secret = """`,
      `    abc"123`,
      `    """;`,
      `var connection = """Server=db;Password=S3cr3t!;""";`,
      `var other = """`,
      `    Server=db;`,
      `    Password=S3cr3t!;`,
      `    """;`,
      `var pwd = """`,
      `    a label`,
      `    in two lines`,
      `    """;`,
      `var apiKey = """***""";`,
      `var text = """hunter2!""";`,
      `var token = """Password={0}""";`,
    ]);

    expect(lines).toEqual([1, 2, 5, 6]);
  });

  it("reports the settings that let XML documents load entities", async () => {
    const statements = [
      `s.DtdProcessing = DtdProcessing.Parse;`,
      `s.XmlResolver = new XmlUrlResolver();`,
      `s.ProhibitDtd = false;`,
      `s.ProhibitDtd = true;`,
      `s.XmlResolver = null;`,
      `s.XmlResolver = new XmlSecureResolver();`,
      `s.DtdProcessing = DtdProcessing.Ignore;`,
    ];

    expect(await inMethod("no-insecure-xml-dtd", statements)).toEqual([1, 2, 3]);
  });

  it("reports the deserializers of the framework, also by their qualified name", async () => {
    const statements = [
      `new System.Web.UI.LosFormatter();`,
      `new global::LosFormatter();`,
      `new List<int>();`,
      `var x = Other.Auto;`,
    ];

    expect(await inMethod("no-insecure-deserializer", statements)).toEqual([1, 2]);
  });
});

describe("tasks", () => {
  it("accepts a task awaited on every path before its use", async () => {
    const statements = [
      `await (t.ConfigureAwait(false));`,
      `var a = t.Result;`,
      `await Task.WhenAll(new[] { u, v });`,
      `var b = u.Result + v.Result;`,
      `while (c) { await w; }`,
      `var d = w.Result;`,
      `if (c) { await x; var e = x.Result; }`,
      `await Task.WhenAny(y);`,
      `var f = y.Result;`,
      `await z.Other();`,
      `var g = z.Result;`,
    ];
    const signature =
      "async Task M(bool c, Task<int> t, Task<int> u, Task<int> v, Task<int> w, Task<int> x, Task<int> y, Task<int> z)";

    expect(await inMethod("no-blocking-async", statements, signature)).toEqual([6, 9, 11]);
  });

  it("follows the declaration of a name, the nearest first", async () => {
    const code = [
      `class A {`,
      `  Task<int> Pending { get; set; }`,
      `  int Count { get; set; }`,
      `  int _none;`,
      `  void M(int first) {`,
      `    var a = Pending.Result;`,
      `    var b = Count.Result;`,
      `    var c = (LoadAsync()).Result;`,
      `    var d = unknown.Result;`,
      `    var later = first.Result;`,
      `    int e = 1, f = e.Result;`,
      `    var g = Local().Result;`,
      `    var h = this.Local().Result;`,
      `    var i = other.Local().Result;`,
      `    var j = _none.Result;`,
      `    var k = Task.CompletedTask; k.Wait();`,
      `    var l = Plain().Result;`,
      `    Func<int> m = () => { return Pending.Result; };`,
      `    var n = "x".Result;`,
      `    Task<int> Local() => null;`,
      `    int Plain() => 1;`,
      `  }`,
      `}`,
      `Task<int> t = null; t.Wait();`,
    ].join("\n");

    expect(await linesOf("no-blocking-async", code)).toEqual([6, 8, 12, 13, 16, 18]);
  });

  it("reports blocking on several tasks, and GetResult only on a task's awaiter", async () => {
    const statements = [
      `Task.WaitAny(a, b);`,
      `LoadAsync().GetAwaiter().GetResult();`,
      `LoadAsync().GetAwaiter().GetResult(1);`,
      `x.Other().GetResult();`,
      `Other.WaitAll(a);`,
      `signal.Wait();`,
    ];

    expect(await inMethod("no-blocking-async", statements)).toEqual([1, 2]);
  });

  it("reports async void methods and local functions, but not the ones that return a task", async () => {
    const code = [
      `class A {`,
      `  async void M(object a, int b) {`,
      `    async void Inner() { }`,
      `    async Task Other() { }`,
      `    void Plain() { }`,
      `  }`,
      `}`,
    ].join("\n");

    expect(await linesOf("no-async-void", code)).toEqual([2, 3]);
  });
});

describe("other reliability rules", () => {
  it("rethrow: ignores new exceptions, functions inside the catch and other variables", async () => {
    const statements = [
      `try { } catch (Exception e) { throw e; }`,
      `try { } catch (Exception e) { throw new Exception(); }`,
      `try { } catch (Exception e) { throw; }`,
      `try { } catch (Exception e) { Run(() => { throw e; }); }`,
      `try { } catch (Exception) { throw e; }`,
      `throw e;`,
    ];

    expect(await inMethod("preserve-stack-on-rethrow", statements)).toEqual([1]);
  });

  it("NaN: only equality comparisons", async () => {
    const statements = [`x = a != float.NaN;`, `x = (double.NaN) == a;`, `x = a > double.NaN;`, `x = a == b;`];

    expect(await inMethod("no-compare-nan", statements)).toEqual([1, 2]);
  });

  it("locks: the same between parentheses", async () => {
    const statements = [`lock ((this)) { }`, `lock (((typeof(A)))) { }`, `lock (("name")) { }`, `lock ((_sync)) { }`];

    expect(await inMethod("no-unsafe-lock-target", statements)).toEqual([1, 2, 3]);
  });

  it("locks: this, types and strings, but not private objects", async () => {
    const statements = [`lock (this) { }`, `lock (typeof(A)) { }`, `lock ("name") { }`, `lock (_sync) { }`];

    expect(await inMethod("no-unsafe-lock-target", statements)).toEqual([1, 2, 3]);
  });
});

describe("comments", () => {
  it("joins the lines of commented-out code and reports each block once", async () => {
    const code = [
      `// var a = 1;`,
      `// return a;`,
      `class A {`,
      `  /* private int b; */`,
      `  // public int C { get; set; }`,
      ``,
      `  // a { b`,
      `  // x;`,
      `  // Done: see the notes;`,
      `  /// <code>var a = 1;</code>`,
      `}`,
    ].join("\n");
    const { issues } = await analyzeSnippet(code);

    expect(
      issues
        .filter((i) => i.ruleId === "csharp:commented-out-code")
        .map(({ range }) => [range.startLine, range.endLine]),
    ).toEqual([
      [1, 2],
      [4, 4],
      [5, 5],
    ]);
  });
});
