import { describe, expect, it } from "vitest";
import { inMethod, linesOf } from "./helpers.js";

/** The lines of the members of a controller that a rule reports, numbered from 1. */
const inController = async (id: string, members: string[], attributes = "", name = "Orders") =>
  (await linesOf(id, `${attributes} public class ${name}Controller : Controller {\n${members.join("\n")}\n}`)).map(
    (line) => line - 1,
  );

describe("rules about the functions of a server", () => {
  it("unchecked-object-access looks at the actions of who signed in", async () => {
    const members = [
      "public async Task<IActionResult> A(int orderId) { return Ok(await db.Orders.FirstOrDefaultAsync(o => o.Id == orderId)); }",
      "public IActionResult B(int id) { var o = db.Orders.Find(id); if (o.OwnerId != me) { return Forbid(); } return Ok(o); }",
      "[AllowAnonymous] public IActionResult C(int id) { return Ok(db.Products.Find(id)); }",
      '[Authorize(Roles = "Admin")] public IActionResult D(int id) { return Ok(db.Orders.Find(id)); }',
      "public IActionResult E(string name) { return Ok(db.Orders.Find(name)); } public IActionResult F(int id) { return Ok(id); }",
      "private IActionResult G(int id) { return Ok(db.Orders.Find(id)); }",
    ];

    expect(await inController("unchecked-object-access", members, "[Authorize]")).toEqual([1]);
    expect(await inController("unchecked-object-access", members.slice(0, 1))).toEqual([]);
  });

  it("unbounded-page-size asks for a maximum", async () => {
    const members = [
      "public IActionResult A(int size) { return Ok(db.Orders.Skip(1).Take(size)); }",
      "public IActionResult B(int size) { if (size > 100) { size = 100; } return Ok(db.Orders.Take(size)); }",
      "public IActionResult C([Range(1, 100)] int size) { return Ok(db.Orders.Take(size)); }",
      "public IActionResult D() { var n = 5; return Ok(db.Orders.Take(n).Take(10)); }",
      "private void E(int size) { db.Orders.Take(size); }",
    ];

    expect(await inController("unbounded-page-size", members)).toEqual([1]);

    expect(await inMethod("unbounded-page-size", ['app.MapGet("/a", (int size) => db.Orders.Take(size));'])).toEqual([
      1,
    ]);
  });

  it("login-without-limit wants the wrong passwords counted", async () => {
    const calls = [
      "await users.CheckPasswordAsync(user, password);",
      "await signIn.CheckPasswordSignInAsync(user, password, false);",
      "await signIn.CheckPasswordSignInAsync(user, password, true);",
    ];

    expect(await inMethod("login-without-limit", calls)).toEqual([1, 2]);
    expect(await inMethod("login-without-limit", [calls[0] ?? "", "await users.AccessFailedAsync(user);"])).toEqual([]);
  });

  it("change-on-get and unverified-webhook look also at minimal APIs", async () => {
    const calls = [
      'app.MapGet("/a/delete", async (int id, Db db) => { await db.Orders.Where(o => o.Id == id).ExecuteDeleteAsync(); });',
      'app.MapPost("/webhooks/pay", (Payment p) => Save(p));',
      'app.MapPost("/webhooks/pay", (Payment p) => Save(Verify(p)));',
      'app.MapGet("/a", (Db db) => db.Orders); app.MapPost("/a", (Db db) => db.SaveChanges());',
    ];

    expect(await inMethod("change-on-get", calls)).toEqual([1]);
    expect(await inMethod("unverified-webhook", calls)).toEqual([2]);
  });

  it("key-in-address reads the query and the parameters", async () => {
    const members = [
      "public IActionResult A([FromQuery] string apiKey) { return Ok(); }",
      'public IActionResult B() { return Ok(Request.Query["access_token"]); }',
      'public IActionResult C([FromQuery] string name, string apiKey) { return Ok(Request.Query["name"] + map["password"]); }',
    ];

    expect(await inController("key-in-address", members)).toEqual([1, 2]);
  });

  it("exposed-api-docs accepts a condition and who signs in", async () => {
    const calls = [
      "app.MapOpenApi();",
      "app.MapOpenApi().RequireAuthorization();",
      "if (isDevelopment) { app.UseSwagger(); }",
    ];

    expect(await inMethod("exposed-api-docs", calls)).toEqual([1]);
  });

  it("csrf-protection-off looks at forms and not at APIs", async () => {
    const members = ["[IgnoreAntiforgeryToken] public IActionResult A() { return Ok(); }"];

    expect(await inController("csrf-protection-off", members)).toEqual([1]);
    expect(await inController("csrf-protection-off", members, "[ApiController]")).toEqual([]);
    expect(await inMethod("csrf-protection-off", ['app.MapPost("/a", Save).DisableAntiforgery();'])).toEqual([1]);
  });

  it("unverified-jwt reads the settings", async () => {
    const settings = [
      "options.RequireHttpsMetadata = false;",
      "options.TokenValidationParameters.ValidateAudience = false;",
      "if (isDevelopment) { options.RequireHttpsMetadata = false; } options.ValidateOther = false;",
    ];

    expect(await inMethod("unverified-jwt", settings)).toEqual([1, 2]);
  });

  it("open-cors sees an origin that is repeated", async () => {
    const lines = [
      'Response.Headers["Access-Control-Allow-Origin"] = Request.Headers["Origin"];',
      'Response.Headers.Append("Access-Control-Allow-Origin", Request.Headers.Origin);',
      'Response.Headers["Access-Control-Allow-Origin"] = origin;',
    ];

    expect(await inMethod("open-cors", lines)).toEqual([1, 2]);
  });
});
