// The functions a server offers to the pages and to other programs.
import type { Node } from "web-tree-sitter";
import { API_RULES } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { contains, namedChildrenOf } from "../../syntax.js";
import { define } from "../define.js";
import { args, invocation, memberAssigned } from "../expressions.js";
import { usesName } from "../values.js";
import {
  attributeName,
  attributesOf,
  bare,
  classOf,
  functionsAround,
  isAction,
  isInCondition,
  nameOf,
  textOf,
} from "./request.js";

const attributeOf = (declaration: Node | undefined, name: RegExp) =>
  declaration && attributesOf(declaration).find((a) => name.test(attributeName(a)));

/** An attribute of an action, or the one of its controller. */
const ruleOf = (action: Node, name: RegExp) => attributeOf(action, name) ?? attributeOf(classOf(action), name);

const parametersOf = (fn: Node) => namedChildrenOf(fn.childForFieldName("parameters"));
const parameterName = (parameter: Node) => parameter.childForFieldName("name")?.text ?? "";

const READS = /^(Find|First|FirstOrDefault|Single|SingleOrDefault)(Async)?$/;
const LOOKS_AT_USER =
  /\b(User|_?currentUser\w*|ClaimsPrincipal|HttpContext)\b|[Aa]uthoriz(e|ation)|[Oo]wner|[Tt]enant|Permission|UserId|GetUser/;

/** The query of an action that looks for an object with an identifier the client gives. */
function objectQuery(action: Node): Node | undefined {
  const names = parametersOf(action)
    .map(parameterName)
    .filter((name) => /^id$|Id$/.test(name));
  const body = action.childForFieldName("body");
  let found: Node | undefined;

  if (body && names.length > 0) {
    contains(body, (node) => {
      const isRead = node.type === "invocation_expression" && READS.test(invocation(node).name ?? "");

      if (isRead && args(node).some((arg) => names.some((name) => usesName(arg, name)))) {
        found = node;
      }

      return found !== undefined;
    });
  }

  return found;
}

const uncheckedObject: Rule = {
  definition: define("unchecked-object-access", {
    ...API_RULES["unchecked-object-access"],
    noncompliantExample:
      "[Authorize] public class OrdersController : ControllerBase { [HttpGet] public IActionResult Get(int id) { return Ok(db.Orders.Find(id)); } }",
    compliantExample:
      "[Authorize] public class OrdersController : ControllerBase { [HttpGet] public IActionResult Get(int id) { return Ok(db.Orders.Single(o => o.Id == id && o.OwnerId == User.GetId())); } }",
  }),
  visit(node, ctx) {
    const authorize = isAction(node) ? ruleOf(node, /^Authorize$/) : undefined;
    const body = node.childForFieldName("body");

    // `[Authorize(Roles = "Admin")]` already says who can see all the objects.
    if ((!authorize && !ctx.project.isGuarded) || authorize?.text.includes("(") || !isAction(node) || !body) {
      return;
    }

    const query = attributeOf(node, /^AllowAnonymous$/) ? undefined : objectQuery(node);

    if (query && !LOOKS_AT_USER.test(body.text)) {
      ctx.report(
        query,
        "Every user who signed in can ask for the objects of the others; check who this one belongs to.",
      );
    }
  },
};

const unboundedPage: Rule = {
  definition: define("unbounded-page-size", {
    ...API_RULES["unbounded-page-size"],
    noncompliantExample:
      "public class OrdersController : ControllerBase { [HttpGet] public IActionResult List(int size) { return Ok(db.Orders.Take(size)); } }",
    compliantExample:
      "public class OrdersController : ControllerBase { [HttpGet] public IActionResult List(int size) { return Ok(db.Orders.Take(Math.Min(size, 100))); } }",
  }),
  visit(node, ctx) {
    const [size] = node.type === "invocation_expression" && invocation(node).name === "Take" ? args(node) : [];
    const name = size?.type === "identifier" ? size.text : undefined;
    const fn = name === undefined ? undefined : functionsAround(node).find((f) => isAction(f) || isEndpoint(f));
    const parameter = fn && parametersOf(fn).find((p) => parameterName(p) === name);

    if (!size || !fn || !parameter || attributeOf(parameter, /^Range$/)) {
      return;
    }

    const isLimited = new RegExp(
      String.raw`\b${name}\s*(>|<|=\s*Math\.)|Math\.(Min|Clamp)\(\s*${name}\b|[<>]=?\s*${name}\b`,
    );

    if (!isLimited.test(fn.text)) {
      ctx.report(size, "The client can ask for every row; use the smaller of this number and a limit of yours.");
    }
  },
};

/** The function of a minimal API: `app.MapGet("/orders", (int size) => …)`. */
function isEndpoint(fn: Node): boolean {
  const call = fn.parent?.parent?.parent;

  return call?.type === "invocation_expression" && /^Map[A-Z]/.test(invocation(call).name ?? "");
}

const unlimitedLogin: Rule = {
  definition: define("login-without-limit", {
    ...API_RULES["login-without-limit"],
    noncompliantExample:
      "var result = await signIn.PasswordSignInAsync(name, password, isPersistent: false, lockoutOnFailure: false);",
    compliantExample:
      "var result = await signIn.PasswordSignInAsync(name, password, isPersistent: false, lockoutOnFailure: true);",
    references: [...API_RULES["login-without-limit"].references, REF.passwordSignIn],
  }),
  visit(node, ctx) {
    const { name = "" } = node.type === "invocation_expression" ? invocation(node) : {};
    const isUncounted = /^(Check)?PasswordSignInAsync$/.test(name) && args(node).at(-1)?.text === "false";
    const isPlain = name === "CheckPasswordAsync" && !/AccessFailed|RateLimit/.test(ctx.root.text);

    if (isUncounted || isPlain) {
      ctx.report(
        node,
        "The wrong passwords are not counted; lock the account after some, with lockoutOnFailure: true.",
      );
    }
  },
};

const SAVES = /^(SaveChanges|ExecuteDelete|ExecuteUpdate|ExecuteSqlRaw|ExecuteSqlInterpolated)(Async)?$/;

const savesData = (code: Node) =>
  contains(code, (n) => n.type === "invocation_expression" && SAVES.test(invocation(n).name ?? ""));

const changeOnGet: Rule = {
  definition: define("change-on-get", {
    ...API_RULES["change-on-get"],
    noncompliantExample:
      "public class OrdersController : Controller { [HttpGet] public IActionResult Delete(int id) { db.Remove(db.Orders.Find(id)); db.SaveChanges(); return Ok(); } }",
    compliantExample:
      "public class OrdersController : Controller { [HttpPost] public IActionResult Delete(int id) { db.Remove(db.Orders.Find(id)); db.SaveChanges(); return Ok(); } }",
  }),
  visit(node, ctx) {
    const isGet = isAction(node) && attributeOf(node, /^HttpGet$/) !== undefined;
    const isMapped = node.type === "invocation_expression" && invocation(node).name === "MapGet";

    if ((isGet || isMapped) && savesData(node)) {
      ctx.report(
        (isGet && node.childForFieldName("name")) || node,
        "A link in another site is enough to start this change; answer to POST or DELETE.",
      );
    }
  },
};

const unverifiedWebhook: Rule = {
  definition: define("unverified-webhook", {
    ...API_RULES["unverified-webhook"],
    noncompliantExample:
      "public class WebhookController : ControllerBase { [HttpPost] public IActionResult Paid(Payment payment) { orders.MarkPaid(payment.Order); return Ok(); } }",
    compliantExample:
      "public class WebhookController : ControllerBase { [HttpPost] public IActionResult Paid(Payment payment) { VerifySignature(Request); orders.MarkPaid(payment.Order); return Ok(); } }",
  }),
  visit(node, ctx) {
    const isPost = isAction(node) && attributeOf(node, /^HttpPost$/) !== undefined;
    const [path] = node.type === "invocation_expression" && invocation(node).name === "MapPost" ? args(node) : [];
    const code = isPost ? classOf(node) : node;
    const owner = classOf(node)?.childForFieldName("name")?.text ?? "";
    const name = isPost
      ? `${owner} ${node.childForFieldName("name")?.text ?? ""}`
      : ((path && textOf(path, ctx)) ?? "");

    if (
      /hook/i.test(name) &&
      !/signature|verif|hmac|secret|FixedTimeEquals|ConstructEvent|Authorize/i.test(code?.text ?? "")
    ) {
      ctx.report(
        (isPost && node.childForFieldName("name")) || node,
        "Everybody can call this address; check the signature of the message.",
      );
    }
  },
};

const KEYS = /^(x[-_])?(api[-_]?key|access[-_]?token|client[-_]?secret|secret|password|pwd)$/i;

/** `Request.Query["api_key"]`. */
function queryKey(node: Node, ctx: RuleContext): string | undefined {
  const object = node.childForFieldName("expression");
  const [key] = namedChildrenOf(node.childForFieldName("subscript")).flatMap(namedChildrenOf);

  return object && nameOf(object) === "Query" && key ? textOf(bare(key), ctx) : undefined;
}

const keyInAddress: Rule = {
  definition: define("key-in-address", {
    ...API_RULES["key-in-address"],
    noncompliantExample: 'var key = Request.Query["api_key"];',
    compliantExample: "var key = Request.Headers.Authorization;",
  }),
  visit(node, ctx) {
    const isParameter = node.type === "parameter" && attributeOf(node, /^FromQuery$/) !== undefined;
    const key = node.type === "element_access_expression" ? queryKey(node, ctx) : undefined;

    if (KEYS.test(isParameter ? parameterName(node) : (key ?? ""))) {
      ctx.report(node, "The address stays in the logs; receive this in the Authorization header or in the body.");
    }
  },
};

const DOCS = /^(UseSwagger(UI)?|UseReDoc|MapOpenApi|MapScalarApiReference)$/;

const exposedDocs: Rule = {
  definition: define("exposed-api-docs", {
    ...API_RULES["exposed-api-docs"],
    noncompliantExample: "app.UseSwaggerUI();",
    compliantExample: "if (app.Environment.IsDevelopment()) { app.UseSwaggerUI(); }",
  }),
  visit(node, ctx) {
    const isPage = node.type === "invocation_expression" && DOCS.test(invocation(node).name ?? "");
    const isGuarded = isPage && invocation(node.parent?.parent ?? node).name === "RequireAuthorization";

    if (isPage && !isGuarded && !isInCondition(node)) {
      ctx.report(node, "Everybody can read the description of this API; check that it is meant for others.");
    }
  },
};

const csrfOff: Rule = {
  definition: define("csrf-protection-off", {
    name: "Turning off the protection from forged requests should be reviewed",
    type: "security-hotspot",
    severity: "major",
    tags: ["api", "csrf"],
    effortMinutes: 15,
    description: "Reports `[IgnoreAntiforgeryToken]` and `DisableAntiforgery()`.",
    rationale:
      "Another site can then send the form in place of the visitor, with their session (CWE-352). It is right for an API that asks for a token in the `Authorization` header, which browsers do not add by themselves; not for one that uses cookies.",
    exceptions: "Controllers with `[ApiController]` are ignored.",
    noncompliantExample:
      "public class OrdersController : Controller { [HttpPost, IgnoreAntiforgeryToken] public IActionResult Pay(int id) { return Ok(); } }",
    compliantExample:
      "public class OrdersController : Controller { [HttpPost, ValidateAntiForgeryToken] public IActionResult Pay(int id) { return Ok(); } }",
    references: [REF.aspAntiforgery, REF.cwe352],
  }),
  visit(node, ctx) {
    const isOff = node.type === "invocation_expression" && invocation(node).name === "DisableAntiforgery";
    const isDeclaration = node.type === "method_declaration" || node.type === "class_declaration";
    const attribute = isDeclaration ? attributeOf(node, /^IgnoreAntiforgeryToken$/) : undefined;
    const owner = node.type === "class_declaration" ? node : classOf(node);

    if (isOff || (attribute && !attributeOf(owner, /^ApiController$/))) {
      ctx.report(
        attribute ?? node,
        "Another site can send this request with the session of the visitor; check how they sign in.",
      );
    }
  },
};

const TOKEN_CHECKS =
  /^(Validate(Issuer|Audience|Lifetime|IssuerSigningKey)|Require(SignedTokens|ExpirationTime|HttpsMetadata))$/;

const unverifiedJwt: Rule = {
  definition: define("unverified-jwt", {
    equivalents: { dotnet: ["CA5404"] },
    name: "The checks on a JWT should stay on",
    type: "vulnerability",
    severity: "critical",
    tags: ["api"],
    effortMinutes: 15,
    description:
      "Reports `ValidateIssuer`, `ValidateAudience`, `ValidateLifetime`, `ValidateIssuerSigningKey`, `RequireSignedTokens`, `RequireExpirationTime` and `RequireHttpsMetadata` set to `false`.",
    rationale:
      "Without one of these checks the server accepts tokens that are expired, made for another application or signed by somebody else (CWE-347).",
    noncompliantExample: "var parameters = new TokenValidationParameters { ValidateLifetime = false };",
    compliantExample:
      'var parameters = new TokenValidationParameters { ValidIssuer = "https://id.example.com", ValidateLifetime = true };',
    references: [REF.ca5404, REF.rfc8725, REF.cwe347],
  }),
  visit(node, ctx) {
    const check = memberAssigned(node) ?? "";

    if (TOKEN_CHECKS.test(check) && node.childForFieldName("right")?.text === "false" && !isInCondition(node)) {
      ctx.report(node, `Leave ${check} on: without it the server accepts tokens it should refuse.`);
    }
  },
};

/** The rules about the functions of a server. */
export const API: Rule[] = [
  uncheckedObject,
  unboundedPage,
  unlimitedLogin,
  changeOnGet,
  unverifiedWebhook,
  keyInAddress,
  exposedDocs,
  csrfOff,
  unverifiedJwt,
];
