import { describe, expect, it } from "vitest";
import { inMethod, linesOf } from "./helpers.js";

const CASES: [id: string, reported: number[], code: string[]][] = [
  [
    "weak-content-policy",
    [1, 2, 3],
    [
      'Response.Headers["Content-Security-Policy"] = "script-src *";',
      'context.Response.Headers.Append("Content-Security-Policy", "default-src https:");',
      'Response.Headers.Remove("Content-Security-Policy");',
      'Response.Headers.ContentSecurityPolicy = policy; other.ContentSecurityPolicy = "script-src *";',
      'list.Add("a", "b"); list.Remove("Content-Security-Policy"); map.Add("Content-Security-Policy");',
    ],
  ],
  [
    "weak-transport-security",
    [1, 2],
    [
      "services.AddHsts(o => o.MaxAge = TimeSpan.FromHours(1));",
      'Response.Headers.StrictTransportSecurity = "max-age=60";',
      "services.AddHsts(o => { o.MaxAge = TimeSpan.FromDays(365); o.MaxAge = age; o.MaxAge = TimeSpan.FromDays(days); });",
      "cookie.MaxAge = TimeSpan.FromDays(1); services.AddOther(o => o.MaxAge = TimeSpan.FromDays(1));",
    ],
  ],
  [
    "open-framing",
    [1, 2],
    [
      'Response.Headers.Remove("X-Frame-Options");',
      'Response.Headers.Append("X-Frame-Options", "ALLOW-FROM https://a.example");',
      "services.AddAntiforgery(o => o.SuppressXFrameOptionsHeader = false);",
    ],
  ],
  [
    "open-framing",
    [],
    [
      'Response.Headers.Remove("X-Frame-Options"); options.SuppressXFrameOptionsHeader = true;',
      "Response.Headers.ContentSecurityPolicy = \"frame-ancestors 'self'\";",
    ],
  ],
  [
    "server-disclosure",
    [1, 2],
    [
      'Response.Headers.Add("X-Powered-By", "Shop");',
      'Response.Headers.Server = "Kestrel/10";',
      'Response.Headers.Remove("X-Powered-By"); Response.Headers.Server = "web";',
    ],
  ],
  [
    "cross-site-cookie",
    [1],
    ["options.Cookie.SameSite = SameSiteMode.None;", "options.MinimumSameSitePolicy = SameSiteMode.None;"],
  ],
  [
    "shared-private-page",
    [1],
    [
      'Response.Headers.CacheControl = "public, max-age=60"; Show(User.Identity);',
      'void N() { Response.Headers.ETag = "a"; }',
    ],
  ],
];

describe("rules about the headers of the answers", () => {
  it.each(CASES)("%s reports the lines %j", async (id, reported, code) => {
    expect(await inMethod(id, code)).toEqual(reported);
  });

  it("looks at the cache of the actions that ask to sign in", async () => {
    const code = `[Authorize, ResponseCache(Duration = 60)]
public class AController : Controller {
  public IActionResult A() { return View(); }
  [AllowAnonymous] public IActionResult B() { return View(); }
  [ResponseCache(NoStore = true)] public IActionResult C() { return View(); }
  [ResponseCache(CacheProfileName = "a")] public IActionResult D() { return View(); }
}
public class BController : Controller {
  [ResponseCache(Duration = 60)] public IActionResult A() { return View(); }
  [Authorize] public IActionResult B() { return View(); }
}`;

    expect(await linesOf("shared-private-page", code)).toEqual([3]);
  });

  it("leaves a public answer alone", async () => {
    expect(await inMethod("shared-private-page", ['Response.Headers.CacheControl = "public";'])).toEqual([]);
  });

  it("names the headers an application does not set", async () => {
    const code = "var b = WebApplication.CreateSlimBuilder(args);\nvar h = Host.CreateBuilder(args);";

    expect(await linesOf("missing-security-headers", code)).toEqual([1]);
  });
});
