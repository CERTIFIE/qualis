// The headers a server adds to its answers to protect the pages.
import type { Node } from "web-tree-sitter";
import { HEADER_RULES, HttpHeaders, type HeaderProblems, type HeaderRuleId } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { contains, namedChildrenOf } from "../../syntax.js";
import { define } from "../define.js";
import { args, invocation, memberAssigned } from "../expressions.js";
import {
  attributeName,
  attributesOf,
  classOf,
  functionsAround,
  isAction,
  memberOf,
  nameOf,
  textOf,
} from "./request.js";

/** The headers that `IHeaderDictionary` offers as properties. */
const PROPERTIES: Readonly<Record<string, string>> = {
  ContentSecurityPolicy: "Content-Security-Policy",
  StrictTransportSecurity: "Strict-Transport-Security",
  XFrameOptions: "X-Frame-Options",
  XContentTypeOptions: "X-Content-Type-Options",
  XXSSProtection: "X-XSS-Protection",
  XPoweredBy: "X-Powered-By",
  Server: "Server",
  CacheControl: "Cache-Control",
};

const SETTERS = new Set(["Add", "Append", "TryAdd", "AddHeader", "AppendHeader"]);

const isHeaders = (node: Node | null | undefined) =>
  node !== null && node !== undefined && nameOf(node).endsWith("Headers");

/** The header that the left side of an assignment names: `Headers["X"]` and `Headers.XFrameOptions`. */
function assignedHeader(left: Node, ctx: RuleContext): string | undefined {
  const [key] = namedChildrenOf(left.childForFieldName("subscript")).flatMap(namedChildrenOf);

  if (key) {
    return textOf(key, ctx);
  }

  const member = memberOf(left);

  return member && isHeaders(member.object) && Object.hasOwn(PROPERTIES, member.name)
    ? PROPERTIES[member.name]
    : undefined;
}

/** The header a node sets, with its value when it is written in the code. */
function headerOf(node: Node, ctx: RuleContext): { name: string; value: string | undefined } | undefined {
  if (node.type === "assignment_expression") {
    const left = node.childForFieldName("left");
    const right = node.childForFieldName("right");
    const name = left ? assignedHeader(left, ctx) : undefined;

    return name === undefined || !right ? undefined : { name, value: textOf(right, ctx) };
  }

  const isSetter = node.type === "invocation_expression" && SETTERS.has(invocation(node).name ?? "");
  const [key, given, ...others] = isSetter ? args(node) : [];
  const name = key && given && others.length === 0 ? textOf(key, ctx) : undefined;

  return name === undefined || !given ? undefined : { name, value: textOf(given, ctx) };
}

/** `Headers.Remove("X-Frame-Options")`. */
function removedHeader(node: Node, ctx: RuleContext): HeaderProblems {
  const { receiver, name } = node.type === "invocation_expression" ? invocation(node) : { receiver: null, name: "" };
  const [key] = name === "Remove" && isHeaders(receiver) ? args(node) : [];
  const header = key && textOf(key, ctx);

  return header === undefined || (header.toLowerCase() === "x-frame-options" && setsAncestors(ctx))
    ? {}
    : HttpHeaders.removed(header);
}

/** Whether the file sets `frame-ancestors`, which takes the place of X-Frame-Options. */
const setsAncestors = (ctx: RuleContext) => /frame-?ancestors/i.test(ctx.root.text);

const SECONDS: Readonly<Record<string, number>> = {
  FromDays: 86_400,
  FromHours: 3600,
  FromMinutes: 60,
  FromSeconds: 1,
};

/** The value of the header that `AddHsts(o => o.MaxAge = TimeSpan.FromDays(30))` sends. */
function transportOption(assignment: Node): string | undefined {
  const isOfHsts = functionsAround(assignment).some((fn) => {
    const call = fn.parent?.parent?.parent;

    return call?.type === "invocation_expression" && invocation(call).name === "AddHsts";
  });
  const right = assignment.childForFieldName("right");

  if (!isOfHsts || right?.type !== "invocation_expression") {
    return undefined;
  }

  const { name = "" } = invocation(right);
  const count = Number(args(right)[0]?.text.replaceAll("_", ""));

  return Object.hasOwn(SECONDS, name) && Number.isFinite(count) ? `max-age=${count * (SECONDS[name] ?? 1)}` : undefined;
}

/** What is wrong with the settings of ASP.NET Core about the headers. */
function settingProblems(node: Node, ctx: RuleContext): HeaderProblems {
  const setting = memberAssigned(node);
  const isOn = node.childForFieldName("right")?.text === "true";

  if (setting === "MaxAge") {
    const value = transportOption(node);

    return value === undefined ? {} : HttpHeaders.written("Strict-Transport-Security", value);
  }

  if (setting === "SuppressXFrameOptionsHeader" && isOn && !setsAncestors(ctx)) {
    return HttpHeaders.removed("X-Frame-Options");
  }

  return setting === "AddServerHeader" && isOn ? HttpHeaders.written("X-Powered-By", "Kestrel") : {};
}

/** Everything wrong with the header that a node sets or takes away. */
function problemsOf(node: Node, ctx: RuleContext): HeaderProblems {
  if (node.type !== "assignment_expression" && node.type !== "invocation_expression") {
    return {};
  }

  const header = headerOf(node, ctx);

  return {
    ...(header?.value !== undefined && HttpHeaders.written(header.name, header.value)),
    ...removedHeader(node, ctx),
    ...settingProblems(node, ctx),
  };
}

/** The examples of each rule about the value of a header. */
const EXAMPLES: Readonly<Partial<Record<HeaderRuleId, [noncompliant: string, compliant: string]>>> = {
  "weak-content-policy": [
    "Response.Headers.ContentSecurityPolicy = \"default-src 'self'; script-src 'self' 'unsafe-inline'\";",
    "Response.Headers.ContentSecurityPolicy = \"default-src 'self'; script-src 'self'\";",
  ],
  "weak-transport-security": [
    "builder.Services.AddHsts(options => { options.MaxAge = TimeSpan.FromDays(30); });",
    "builder.Services.AddHsts(options => { options.MaxAge = TimeSpan.FromDays(365); });",
  ],
  "open-framing": [
    "builder.Services.AddAntiforgery(options => { options.SuppressXFrameOptionsHeader = true; });",
    'Response.Headers.XFrameOptions = "DENY";\nResponse.Headers.ContentSecurityPolicy = "frame-ancestors \'none\'";',
  ],
  "content-type-guessing": [
    'Response.Headers.Remove("X-Content-Type-Options");',
    'Response.Headers.XContentTypeOptions = "nosniff";',
  ],
  "leaky-referrer": [
    'Response.Headers["Referrer-Policy"] = "unsafe-url";',
    'Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";',
  ],
  "old-xss-filter": [
    'Response.Headers.Append("X-XSS-Protection", "1; mode=block");',
    'Response.Headers.Append("X-XSS-Protection", "0");',
  ],
  "server-disclosure": [
    "builder.WebHost.ConfigureKestrel(options => { options.AddServerHeader = true; });",
    "builder.WebHost.ConfigureKestrel(options => { options.AddServerHeader = false; });",
  ],
};

/** The rules about the value of one header. */
export const HEADER_VALUES: Rule[] = (Object.keys(EXAMPLES) as HeaderRuleId[]).map((id) => {
  const [noncompliantExample, compliantExample] = EXAMPLES[id] ?? [];

  return {
    definition: define(id, { ...HEADER_RULES[id], noncompliantExample, compliantExample }),
    visit(node, ctx) {
      const message = problemsOf(node, ctx)[id];

      if (message !== undefined) {
        ctx.report(node, message);
      }
    },
  };
});

export const crossSiteCookie: Rule = {
  definition: define("cross-site-cookie", {
    ...HEADER_RULES["cross-site-cookie"],
    noncompliantExample:
      'Response.Cookies.Append("session", id, new CookieOptions { HttpOnly = true, Secure = true, SameSite = SameSiteMode.None });',
    compliantExample:
      'Response.Cookies.Append("session", id, new CookieOptions { HttpOnly = true, Secure = true, SameSite = SameSiteMode.Lax });',
  }),
  visit(node, ctx) {
    const isOpen =
      memberAssigned(node) === "SameSite" && node.childForFieldName("right")?.text.endsWith("SameSiteMode.None");

    if (isOpen) {
      ctx.report(node, "Every site can send requests with this cookie; check that it is needed, or use Lax.");
    }
  },
};

const attributeOf = (declaration: Node | undefined, name: string) =>
  declaration && attributesOf(declaration).find((a) => attributeName(a) === name);

/** Whether `[ResponseCache(…)]` lets a proxy keep the answer. */
function isSharedCache(attribute: Node | undefined): boolean {
  const options = attribute && namedChildrenOf(attribute).find((c) => c.type === "attribute_argument_list")?.text;

  return (
    options !== undefined &&
    !/NoStore\s*=\s*true|Location\.(None|Client)|CacheProfileName|Duration\s*=\s*0\b/.test(options)
  );
}

const knowsUser = (body: Node) =>
  contains(body, (node) => (node.type === "identifier" && node.text === "User") || nameOf(node) === "Session");

export const sharedPrivatePage: Rule = {
  definition: define("shared-private-page", {
    ...HEADER_RULES["shared-private-page"],
    noncompliantExample:
      "public class AccountController : Controller { [Authorize, ResponseCache(Duration = 600)] public IActionResult Index() { return View(); } }",
    compliantExample:
      "public class AccountController : Controller { [Authorize, ResponseCache(Duration = 600, Location = ResponseCacheLocation.Client)] public IActionResult Index() { return View(); } }",
  }),
  visit(node, ctx) {
    const message = "A proxy can give this answer, made for one user, to another; use private or no-store.";

    if (isAction(node)) {
      const owner = classOf(node);
      const cache = attributeOf(node, "ResponseCache") ?? attributeOf(owner, "ResponseCache");
      const isPrivate =
        (attributeOf(node, "Authorize") ?? attributeOf(owner, "Authorize")) && !attributeOf(node, "AllowAnonymous");

      if (cache && isPrivate && isSharedCache(cache)) {
        ctx.report(node.childForFieldName("name") ?? node, message);
      }

      return;
    }

    const header =
      node.type === "assignment_expression" || node.type === "invocation_expression" ? headerOf(node, ctx) : undefined;
    const isShared = header?.name.toLowerCase() === "cache-control" && HttpHeaders.isShared(header.value ?? "");
    const body = isShared ? functionsAround(node)[0] : undefined;

    if (body && knowsUser(body)) {
      ctx.report(node, message);
    }
  },
};

/** The headers a site should have, with what shows in the file that they are set. */
const EXPECTED: [name: string, isSet: RegExp][] = [
  ["Content-Security-Policy", /content-?security-?policy/i],
  ["Strict-Transport-Security", /UseHsts|strict-?transport-?security/i],
  ["X-Frame-Options", /x-?frame-?options|frame-?ancestors/i],
  ["X-Content-Type-Options", /x-?content-?type-?options/i],
];

export const missingSecurityHeaders: Rule = {
  definition: define("missing-security-headers", {
    name: "A server should send the headers that protect its pages",
    type: "security-hotspot",
    severity: "minor",
    tags: ["http-headers"],
    enabledByDefault: false,
    effortMinutes: 30,
    description:
      "Reports the file that builds an ASP.NET Core application without one of these headers: `Content-Security-Policy`, `Strict-Transport-Security` (`UseHsts()`), `X-Frame-Options`, `X-Content-Type-Options`.",
    rationale:
      "Without them a browser runs the scripts an attacker manages to write in a page, shows the page inside other sites and goes back to HTTP. Often a proxy or another file adds them, and this rule cannot see it: for this reason it is off by default.",
    noncompliantExample: "var app = WebApplication.CreateBuilder(args).Build();\napp.Run();",
    compliantExample:
      "var app = WebApplication.CreateBuilder(args).Build();\napp.UseHsts();\napp.Use((context, next) => {\n    context.Response.Headers.ContentSecurityPolicy = \"default-src 'self'; frame-ancestors 'none'\";\n    context.Response.Headers.XContentTypeOptions = \"nosniff\";\n    return next(context);\n});\napp.Run();",
    references: [REF.owaspHeaders, REF.aspHsts, REF.cwe693],
  }),
  visit(node, ctx) {
    const call = node.type === "invocation_expression" ? invocation(node) : undefined;

    if (!/^Create(Slim)?Builder$/.test(call?.name ?? "") || call?.receiver?.text !== "WebApplication") {
      return;
    }

    const missing = EXPECTED.filter(([, isSet]) => !isSet.test(ctx.root.text)).map(([name]) => name);

    if (missing.length > 0) {
      ctx.report(node, `This application does not set ${missing.join(", ")}; add them here or check the proxy.`);
    }
  },
};
