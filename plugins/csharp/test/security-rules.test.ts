import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import createPlugin from "../src/index.js";
import { linesOf } from "./helpers.js";

/** The start of an address in clear, which the lint of this repository does not want written. */
const CLEAR = ["http", ""].join("://");

/** An action of a controller, on one line. */
const action = (parameters: string, body: string, attributes = "") =>
  `class AController : Controller { ${attributes} public IActionResult A(${parameters}) { ${body} } }`;

/** A rule, the lines of the code it reports and the code itself. */
const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "no-ssrf",
    [1, 2, 3, 4, 5, 6, 7],
    [
      action("string url", "return Ok(client.GetStringAsync(url));"),
      action("Input input", "var address = new Uri(input.Url.Trim()); return Ok(_httpClient.GetAsync(address));"),
      action("", 'var host = Request.Query["h"].ToString(); return Ok(client.GetAsync($"https://{host}/a"));'),
      action("string a", "return Ok(new HttpRequestMessage(HttpMethod.Get, (string)a!));"),
      'app.MapPost("/a", (Page body) => 1); app.MapPost("/b", ([FromBody] Page b) => WebRequest.Create(b?.Url));',
      'app.MapGet("/c", async (string u) => await factory.CreateClient().GetAsync(u ?? "a"));',
      "class E : Controller { public void A(string u) { using var h = new HttpClient(); h.GetAsync(new Uri(u)); } }",
      action("string id", 'return Ok(client.GetAsync($"https://a.example/{id}"));'),
      action("string id", 'return Ok(client.GetAsync("orders/" + id));'),
      action("string id", 'return Ok(client.GetAsync($"{settings.Url}/{id}"));'),
      action("string url", "if (!Allowed.Contains(url)) { return NotFound(); } return Ok(client.GetAsync(url));"),
      action("int id, Input input", "return Ok(client.GetAsync(id)); return Ok(client.GetAsync(input.PageId));"),
      action("string key", "return Ok(cache.GetStringAsync(key));"),
      "class B { public void C(string url) { client.GetAsync(url); } }",
      "class BController : Controller { void C(string url) { client.GetAsync(url); } }",
      "class CController : Controller { [NonAction] public void C(string url) { client.GetAsync(url); } }",
      action("[FromServices] Settings s, HttpClient client", "return Ok(client.GetAsync(s.Url));"),
      'class DController : Controller { const string Root = "https://a.example/"; public void A(string b) { client.GetAsync(Root + b); } }',
    ],
  ],
  [
    "no-path-traversal",
    [1, 2, 3, 4],
    [
      action("string name", "return Ok(File.ReadAllText(Path.Combine(root, name)));"),
      action("IFormFile file", "using var s = new FileStream(Path.Combine(root, file.FileName), FileMode.Create);"),
      action("string name", 'var p = true ? name : "a"; return PhysicalFile(p, "a/b");'),
      "class AModel : PageModel { public void OnGet(string[] n) { System.IO.File.Delete(n[0]); } }",
      action("string name", "return Ok(File.ReadAllText(Path.Combine(root, Path.GetFileName(name))));"),
      action("string n", "var p = Path.GetFullPath(n); if (!p.StartsWith(r)) { } return Ok(File.ReadAllText(p));"),
      action("string n", "switch (n) { case 1: break; } return Ok(File.ReadAllText(n));"),
      action("string name", "return Ok(File.Exists(name));"),
    ],
  ],
  [
    "no-open-redirect",
    [1, 2, 3, 4],
    [
      action("string next", "return Redirect(next);"),
      action("string next", "return new RedirectResult(next);"),
      action("string next", 'Response.Redirect("/" + next);'),
      'app.MapGet("/a", (string next) => { return Results.Redirect(next); });',
      action("string next", "if (Url.IsLocalUrl(next)) { return Redirect(next); }"),
      action("string id", 'return Redirect("/users/" + id);'),
      action("string id", "return RedirectToAction(id); router.Redirect(id);"),
    ],
  ],
  [
    "no-request-regex",
    [1, 2],
    [
      action("string q", "return Ok(new Regex(q));"),
      action("string q", 'return Ok(Regex.IsMatch("a", "^" + q));'),
      action("string q", 'return Ok(new Regex(Regex.Escape(q))); return Ok(Regex.IsMatch(q, "a"));'),
    ],
  ],
  [
    "no-reflected-xss",
    [1, 2, 3, 4],
    [
      action("string n", 'return Content($"<b>{n}</b>", "text/html");'),
      action("string n", "return Ok(new HtmlString(n));"),
      action("string n", "return Ok(Html.Raw(n));"),
      action("string n", 'Response.WriteAsync("<b>" + n);'),
      action("string n", 'return Content(n); return Content(n, "text/plain"); return Ok(Html.Raw(text));'),
      action("string n", 'Response.WriteAsync(n); writer.WriteAsync("<b>" + n); return View(n);'),
    ],
  ],
  [
    "open-cors",
    [1, 2, 3, 4, 5, 6],
    [
      "policy.WithMethods(a).AllowAnyOrigin();",
      "policy.SetIsOriginAllowed(_ => true);",
      'policy.WithOrigins("*");',
      'Response.Headers.Append("Access-Control-Allow-Origin", "*");',
      'Response.Headers["access-control-allow-origin"] = "*";',
      'Response.Headers.AccessControlAllowOrigin = "*";',
      'policy.WithOrigins("https://a.example"); policy.SetIsOriginAllowed(o => o == a);',
      'Response.Headers.Append("Access-Control-Allow-Origin", origin); Response.Headers["X"] = "*"; x = "*";',
    ],
  ],
  [
    "insecure-cookie",
    [1, 2, 3, 4, 5, 6],
    [
      'Response.Cookies.Append("session", id);',
      'Response.Cookies.Append("theme", id, new CookieOptions { HttpOnly = false });',
      'Response.Cookies.Append("token", id, new CookieOptions { HttpOnly = true });',
      "var o = new CookieOptions { Secure = false };",
      "options.Cookie.HttpOnly = false;",
      "options.Cookie.SecurePolicy = CookieSecurePolicy.None;",
      'Response.Cookies.Append("session", id, new CookieOptions { HttpOnly = true, Secure = true });',
      'Response.Cookies.Append("session", id, options); Response.Cookies.Append("theme", "dark");',
      "var p = new CookieOptions(); link.Secure = false; list.Append(session);",
    ],
  ],
  [
    "exposed-error",
    [1, 2, 3, 4],
    [
      "try { } catch (Exception ex) { return BadRequest(ex.StackTrace); }",
      "try { } catch (Exception e) { return Results.Json(new { Error = e }); }",
      "try { } catch (Exception ex) { return new ObjectResult(ex.ToString()); }",
      "app.UseDeveloperExceptionPage();",
      "if (env.IsDevelopment()) { app.UseDeveloperExceptionPage(); }",
      "try { } catch (Exception ex) { return BadRequest(ex.Message); }",
      "try { } catch (Exception ex) { Log(ex); return StatusCode(500); } return Ok(ex);",
      "try { } catch { return Ok(a); }",
    ],
  ],
  [
    "unrestricted-upload",
    [1, 2, 3, 4],
    [
      action("IFormFile f", "return Ok();", "[DisableRequestSizeLimit]"),
      "options.MultipartBodyLengthLimit = long.MaxValue;",
      action("IFormFile f", "return Ok(Path.Combine(env.WebRootPath, a));"),
      action("List<IFormFile> f", 'return Ok(Path.Combine("wwwroot/files", a));'),
      action("IFormFile f", 'return Ok(Path.Combine("files", a));', "[RequestSizeLimit(10)]"),
      action("string f", "return Ok(env.WebRootPath);"),
      "options.MultipartBodyLengthLimit = 1000;",
    ],
  ],
  [
    "predictable-secret",
    [1, 2, 3, 4],
    [
      "class A { string NewToken() { return new Random().Next().ToString(); } }",
      "class B { void C() { var password = Random.Shared.Next(); } }",
      "class D { Random rnd = new Random(); void C() { user.Otp = rnd.Next(1, 9); } }",
      "class E { void C() { Random.Shared.NextBytes(salt); } }",
      "class F { void C() { var color = Random.Shared.Next(); var token = list.Next(); } }",
    ],
  ],
  [
    "weak-password-hash",
    [1, 2, 3, 4, 5, 6],
    [
      "x = SHA512.HashData(Encoding.UTF8.GetBytes(user.Password + salt));",
      "x = sha.ComputeHash(password);",
      "x = new Rfc2898DeriveBytes(a, salt, 1000);",
      "x = Rfc2898DeriveBytes.Pbkdf2(a, salt, iterations: 10_000, b, 32);",
      "x = KeyDerivation.Pbkdf2(a, salt, prf, 1000, 32);",
      "x = BCrypt.HashPassword(a, 4);",
      "x = SHA256.HashData(content); x = hmac.ComputeHash(password); x = hasher.HashPassword(user, password);",
      "x = Rfc2898DeriveBytes.Pbkdf2(password, salt, 600_000, b, 32); x = new Rfc2898DeriveBytes(a, b, n);",
      "x = new HMACSHA256(key).ComputeHash(password); x = BCrypt.HashPassword(a, 12);",
    ],
  ],
  [
    "timing-unsafe-comparison",
    [1, 2, 3, 4],
    [
      "x = signature == expected;",
      'x = Request.Headers["X-Signature"] != Compute(body);',
      "x = string.Equals(apiKey, given);",
      "x = hash.SequenceEqual(user.Signature);",
      'x = signature == null || signature == "x" || apiKey.Length == size;',
      "x = a == b || token == next || name.Equals(other);",
    ],
  ],
  [
    "logged-secret",
    [1, 2, 3, 4],
    [
      'logger.LogInformation("a {P}", password);',
      '_logger.LogError($"a {user.ApiKey}");',
      'Console.WriteLine("a " + user?.AccessToken);',
      "class A(ILogger<A> l) { void B(string password) { l.LogDebug(password); } }",
      "logger.LogInformation(password.Length, Mask(password), cancellationToken);",
      "writer.WriteLine(password); logger.BeginScope(password);",
    ],
  ],
  [
    "log-injection",
    [1, 2],
    [
      action("string n", '_logger.LogInformation($"a {n}");'),
      action("", 'Console.WriteLine("a " + Request.Path);'),
      action("string n", '_logger.LogInformation("a {N}", n); _logger.LogInformation($"a {m}");'),
    ],
  ],
  [
    "fixed-iv",
    [1, 2, 3, 4, 5],
    [
      "aes.IV = new byte[16];",
      'x = aes.CreateEncryptor(key, Encoding.UTF8.GetBytes("0000"));',
      "class A { static byte[] Iv = { 1, 2 }; void B() { aes.EncryptCbc(a, Iv); } }",
      "class C { void D() { var nonce = new byte[12]; aesGcm.Encrypt(nonce, a, b, c); } }",
      'aes.IV = Convert.FromHexString("00");',
      "class E { void F() { var iv = new byte[16]; RandomNumberGenerator.Fill(iv); aes.IV = iv; } }",
      "aes.IV = iv; aes.GenerateIV(); x = aes.CreateEncryptor(); x = other.Encrypt(new byte[1]);",
      "aes.Key = new byte[16]; aes.IV = Encoding.UTF8.GetBytes(text);",
    ],
  ],
  [
    "no-clear-text",
    [1, 2, 3],
    [
      `x = client.GetStringAsync("${CLEAR}api.acme.io/a");`,
      `client.BaseAddress = new Uri("${CLEAR}api.acme.io");`,
      `x = client.PostAsync($"${CLEAR}api.acme.io/{id}", b);`,
      `x = client.GetStringAsync("${CLEAR}localhost:5000"); x = "${CLEAR}api.acme.io";`,
      'client.BaseAddress = new Uri("https://api.acme.io");',
    ],
  ],
  [
    "slow-regex",
    [1, 2, 3],
    [
      'x = new Regex("^(a+)+$");',
      'class A { [RegularExpression("(b*)*c")] string B; [GeneratedRegex("a+")] partial Regex C(); }',
      'const string P = "(a+)+$"; x = Regex.IsMatch(a, P);',
      'x = new Regex("(a+)+$", RegexOptions.NonBacktracking); x = Regex.IsMatch(a, "(a+)+$", b, TimeSpan.FromSeconds(1));',
      "x = new Regex(a); x = Regex.Escape(b); x = new List(c);",
    ],
  ],
  [
    "missing-authorization",
    [1],
    [
      action("int id", "return Ok();", "[HttpDelete]"),
      action("int id", "return Ok();", "[HttpPost, Authorize]"),
      action("int id", "return Ok();", "[HttpGet]"),
      "[AllowAnonymous] class CController : Controller { [HttpPost] public void A() { } }",
      "class DController : BaseController { [HttpPost] public void A() { } }",
      "class EController : Controller { [HttpPost] public void Login() { } }",
    ],
  ],
  [
    "overposting",
    [2, 3],
    [
      "class Shop : DbContext { public DbSet<User> Users { get; set; } }",
      action("User user", "return Ok();", "[HttpPost]"),
      action("int id, User? user", "return Ok();", "[HttpPut]"),
      action("[Bind(a)] User user", "return Ok();", "[HttpPost]"),
      action("UserInput user", "return Ok();", "[HttpPost]"),
      action("User user", "return Ok();", "[HttpGet]"),
    ],
  ],
  [
    "archive-path",
    [1, 2, 3, 4],
    [
      "class A { void B() { entry.ExtractToFile(Path.Combine(a, entry.FullName)); } }",
      "class C { void D() { var p = Path.Combine(a, e.Entry.FullName); File.Create(p); } }",
      "class E { void F() { ZipFileExtensions.ExtractToFile(entry, a + entry.FullName, true); } }",
      "class K { void L(ZipArchiveEntry e) { File.Create(a + e.FullName); } }",
      "class G { void H() { var p = a + entry.FullName; if (p.StartsWith(a)) { entry.ExtractToFile(p); } } }",
      "class I { void J() { File.Create(file.FullName); entry.ExtractToFile(a + entry.Name); } }",
    ],
  ],
];

describe("the security rules", () => {
  it.each(CASES)("%s reports the lines it should", async (id, reported, code) => {
    expect([...new Set(await linesOf(id, code.join("\n")))]).toEqual(reported);
  });
});

describe("what the rules know of the project", () => {
  const folder = mkdtempSync(path.join(tmpdir(), "qualis-csharp-"));

  afterAll(() => rmSync(folder, { recursive: true }));

  /** The rules that report a controller in a project with another file. */
  const reportedWith = async (other: string) => {
    const plugin = await createPlugin();
    const files = [
      ["Other.cs", other],
      ["A.cs", action("User user", "return Ok();", "[HttpPost]")],
    ].map(([name = "", content = ""]) => {
      const absolutePath = path.join(folder, name);

      writeFileSync(absolutePath, content);

      return { path: name, absolutePath, language: "csharp", content };
    });
    const rules = ["missing-authorization", "overposting"].map((id) => ({ id: `csharp:${id}`, params: {} }));

    await plugin.prepare?.({ baseDir: folder, files, rules: [], options: {}, log: { log: () => undefined } });
    const [, file] = files;
    const { issues } = await plugin.analyzeFile({ file: file!, content: file!.content, rules });

    await plugin.dispose?.();

    return issues.map((i) => i.ruleId);
  };

  it("finds the entities in another file", async () => {
    expect(await reportedWith("class Shop : DbContext { public DbSet<User> Users { get; set; } }")).toEqual([
      "csharp:missing-authorization",
      "csharp:overposting",
    ]);
  });

  it("does not ask for an attribute when the project asks for a user everywhere", async () => {
    expect(await reportedWith("app.MapControllers().RequireAuthorization();")).toEqual([]);
  });
});
