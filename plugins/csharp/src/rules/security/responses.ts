// What a server answers: headers, cookies and errors; and the files it receives.
import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { contains, isFunction, namedChildrenOf, sameNode, walk } from "../../syntax.js";
import { define } from "../define.js";
import { args, invocation, literalText, memberAssigned, simpleName } from "../expressions.js";
import { alwaysTrue } from "../security.js";
import { attributeName, attributesOf, bare, isAction, isInCondition, memberOf, nameOf } from "./request.js";

const ORIGIN_HEADER = "access-control-allow-origin";

const isText = (node: Node | undefined, text: string) =>
  node !== undefined && literalText(bare(node))?.toLowerCase() === text;

/** `Headers["Access-Control-Allow-Origin"] = "*"` and `Headers.AccessControlAllowOrigin = "*"`. */
function opensHeader(assignment: Node): boolean {
  const left = assignment.childForFieldName("left");
  const value = assignment.childForFieldName("right") ?? undefined;

  if (!left || (!isText(value, "*") && !repeatsOrigin(value))) {
    return false;
  }

  const [key] = namedChildrenOf(left.childForFieldName("subscript")).flatMap(namedChildrenOf);

  return nameOf(left) === "AccessControlAllowOrigin" || isText(key, ORIGIN_HEADER);
}

/** `Headers["Access-Control-Allow-Origin"] = Request.Headers["Origin"]`: whoever asks is accepted. */
const repeatsOrigin = (value: Node | undefined) =>
  value !== undefined && /Request\.Headers(\.Origin|\["Origin"\])/i.test(value.text);

/** Whether a call lets every site read the answers. */
function opensCors(call: Node): boolean {
  const { name } = invocation(call);
  const [first, second] = args(call);

  switch (name) {
    case "AllowAnyOrigin":
      return true;
    case "SetIsOriginAllowed":
      return first !== undefined && alwaysTrue(first);
    case "WithOrigins":
      return isText(first, "*");
    case "Add":
    case "Append":
    case "TryAdd":
      return isText(first, ORIGIN_HEADER) && (isText(second, "*") || repeatsOrigin(second));
    default:
      return false;
  }
}

export const openCors: Rule = {
  definition: define("open-cors", {
    name: "Letting every site read the answers should be reviewed",
    type: "security-hotspot",
    severity: "major",
    effortMinutes: 15,
    description: "Reports the CORS header or option that accepts every origin.",
    rationale:
      "Any site can then read the answers of this server from the browser of its visitors. It is right for public data, and a leak for the data of a signed-in user or of an internal network (CWE-942).",
    noncompliantExample: "builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.AllowAnyOrigin()));",
    compliantExample:
      'builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins("https://shop.example.com")));',
    references: [REF.aspCors, REF.cwe942],
  }),
  visit(node, ctx) {
    const isOpen =
      node.type === "invocation_expression"
        ? opensCors(node)
        : node.type === "assignment_expression" && opensHeader(node);

    if (isOpen) {
      // The call alone, without the ones it follows in the chain.
      const method = node.childForFieldName("function")?.childForFieldName("name");

      ctx.report(
        method ?? node,
        "Every site can read these answers; check that the data is public, or list the sites.",
      );
    }
  },
};

const SESSION_COOKIE = /sess|^sid$|token|auth|jwt|login/i;
const FLAGS = ["HttpOnly", "Secure"];

/** The values of the options of a cookie written in `new CookieOptions { … }`. */
function flagsOf(creation: Node): Map<string, string> {
  const pairs = namedChildrenOf(creation.childForFieldName("initializer")).flatMap((e): [string, string][] => [
    [memberAssigned(e) ?? "", e.childForFieldName("right")?.text ?? ""],
  ]);

  return new Map(pairs);
}

/** The flags a new cookie does not have: written as `false`, or missing when it holds a session. */
function missingFlags(options: Node | undefined, isSession: boolean): string[] {
  const flags = options ? flagsOf(options) : new Map<string, string>();

  return FLAGS.filter((flag) => flags.get(flag) === "false" || (isSession && !flags.has(flag)));
}

/** The cookie that `Cookies.Append("name", value, options)` sets; undefined when the options are not known. */
function appendedCookie(call: Node): string[] | undefined {
  const { receiver, name } = invocation(call);

  if (name !== "Append" || !receiver || !nameOf(receiver).endsWith("Cookies")) {
    return undefined;
  }

  const [key, , given] = args(call);
  const options = given && bare(given);
  const isSession = SESSION_COOKIE.test((key && literalText(bare(key))) ?? "");

  return options && options.type !== "object_creation_expression" ? undefined : missingFlags(options, isSession);
}

/** `options.Cookie.HttpOnly = false`, `SecurePolicy = CookieSecurePolicy.None`, `cookie.Secure = false`. */
function turnsOff(assignment: Node): string | undefined {
  const name = memberAssigned(assignment) ?? "";
  const left = assignment.childForFieldName("left");
  const value = assignment.childForFieldName("right")?.text ?? "";
  const owner = left && memberOf(left)?.object;

  if (name === "SecurePolicy" && value.endsWith("CookieSecurePolicy.None")) {
    return "Secure";
  }

  return FLAGS.includes(name) && value === "false" && owner && /cookie/i.test(nameOf(owner)) ? name : undefined;
}

const isCookieType = (creation: Node) =>
  /^(CookieOptions|CookieBuilder|HttpCookie)$/.test(simpleName(creation.childForFieldName("type")) ?? "");

/** Whether an object is the one given to `Append()`, which is looked at together with the name of the cookie. */
const isAppended = (creation: Node) => {
  const call = creation.parent?.parent?.parent;

  return call?.type === "invocation_expression" && appendedCookie(call) !== undefined;
};

function weakFlags(node: Node): string[] {
  switch (node.type) {
    case "invocation_expression":
      return appendedCookie(node) ?? [];
    case "object_creation_expression":
      return isCookieType(node) && !isAppended(node) ? missingFlags(node, false) : [];
    case "assignment_expression":
      return [turnsOff(node) ?? []].flat();
    default:
      return [];
  }
}

export const insecureCookie: Rule = {
  definition: define("insecure-cookie", {
    name: "Session cookies should have the HttpOnly and Secure flags",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description:
      "Reports cookies with `HttpOnly` or `Secure` set to `false`, and cookies whose name says they hold a session or a token without these options.",
    rationale:
      "Without `HttpOnly` any script of the page can read the cookie (CWE-1004); without `Secure` the browser also sends it in clear (CWE-614). Who has the cookie has the session.",
    noncompliantExample: 'Response.Cookies.Append("session", id);',
    compliantExample: 'Response.Cookies.Append("session", id, new CookieOptions { HttpOnly = true, Secure = true });',
    references: [REF.cookieOptions, REF.cwe614, REF.cwe1004],
  }),
  visit(node, ctx) {
    const flags = weakFlags(node);

    if (flags.length > 0) {
      ctx.report(node, `Set ${flags.join(" and ")} on this cookie.`);
    }
  },
};

const ANSWERS =
  /^(Ok|BadRequest|Content|Json|Text|StatusCode|Problem|NotFound|Conflict|UnprocessableEntity|ObjectResult|BadRequestObjectResult|WriteAsync|WriteAsJsonAsync)$/;

/** Whether some code gives the details of an exception that a `catch` around it holds. */
function showsException(answer: Node, caught: string): boolean {
  return contains(answer, (node) => {
    if (node.type !== "identifier" || node.text !== caught) {
      return false;
    }

    const member = node.parent && memberOf(node.parent);

    return !member || !sameNode(member.object, node) || /^(StackTrace|ToString)$/.test(member.name);
  });
}

/** The name an exception has in the nearest `catch`. */
function caughtName(node: Node): string | undefined {
  for (let n = node.parent; n && !isFunction(n); n = n.parent) {
    if (n.type === "catch_clause") {
      const declaration = namedChildrenOf(n).find((c) => c.type === "catch_declaration");

      return declaration?.childForFieldName("name")?.text;
    }
  }

  return undefined;
}

export const exposedError: Rule = {
  definition: define("exposed-error", {
    name: "The details of an error should not be sent to the client",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description:
      "Reports answers that hold the stack or the whole text of an exception, and `UseDeveloperExceptionPage()` used without a condition.",
    rationale:
      "The stack shows paths, versions and queries that help to prepare an attack (CWE-209). Write the details in the log and send a general message.",
    noncompliantExample: "try { Save(); } catch (Exception ex) { return StatusCode(500, ex.ToString()); }",
    compliantExample:
      'try { Save(); } catch (Exception ex) { logger.LogError(ex, "Save failed"); return StatusCode(500); }',
    references: [REF.aspErrors, REF.owaspErrors, REF.cwe209],
  }),
  visit(node, ctx) {
    const isCreated = node.type === "object_creation_expression";
    const isCall = node.type === "invocation_expression";
    const name = isCreated ? simpleName(node.childForFieldName("type")) : isCall && invocation(node).name;

    if (name === "UseDeveloperExceptionPage" && !isInCondition(node)) {
      ctx.report(node, "This middleware shows the stack to everybody; use it only in development.");
    }

    const caught = ANSWERS.test(name || "") ? caughtName(node) : undefined;
    const answer = caught === undefined ? undefined : args(node).find((arg) => showsException(arg, caught));

    if (answer) {
      ctx.report(answer, "This sends the details of the error to the client; log them and send a general message.");
    }
  },
};

const LIMITS = /^(MaxRequestBodySize|MultipartBodyLengthLimit)$/;

/** Whether a file is written in the folder that the site serves to everybody. */
function savesInPublic(action: Node, ctx: RuleContext): void {
  walk(action, (node) => {
    const isPublic =
      (node.type === "string_literal" && /(^|[/\\])wwwroot([/\\]|$)/.test(literalText(node) ?? "")) ||
      (node.type === "member_access_expression" && simpleName(node) === "WebRootPath");

    if (isPublic) {
      ctx.report(node, "These files are saved in a folder served to everybody; save them elsewhere.");
    }
  });
}

const receivesFile = (action: Node) =>
  namedChildrenOf(action.childForFieldName("parameters")).some((p) =>
    /\bIFormFile/.test(p.childForFieldName("type")?.text ?? ""),
  );

export const unrestrictedUpload: Rule = {
  definition: define("unrestricted-upload", {
    name: "Uploaded files should have a limit and stay out of the public folder",
    type: "security-hotspot",
    severity: "major",
    effortMinutes: 20,
    description:
      "Reports `[DisableRequestSizeLimit]` and the other settings that remove the limit of a request, and actions that save the files they receive in `wwwroot`.",
    rationale:
      "Without limits a few requests fill the disk or the memory (CWE-770). A file saved in a public folder can be a page with a script, which the site then serves as its own (CWE-434).",
    noncompliantExample:
      "public class FilesController : Controller { [HttpPost, DisableRequestSizeLimit] public IActionResult Add(IFormFile file) { return Ok(); } }",
    compliantExample:
      "public class FilesController : Controller { [HttpPost, RequestSizeLimit(1_000_000)] public IActionResult Add(IFormFile file) { return Ok(); } }",
    references: [REF.aspUploads, REF.owaspUpload, REF.cwe434, REF.cwe770],
  }),
  visit(node, ctx) {
    const isLimit = node.type === "assignment_expression" && LIMITS.test(memberAssigned(node) ?? "");
    const limit = isLimit ? node.childForFieldName("right")?.text : undefined;

    if (attributesOf(node).some((a) => attributeName(a) === "DisableRequestSizeLimit")) {
      ctx.report(node.childForFieldName("name") ?? node, "Set the limits of the uploads: their size and their number.");
    } else if (limit !== undefined && /^(null|(int|long)\.MaxValue)$/.test(limit)) {
      ctx.report(node, "Set the limits of the uploads: their size and their number.");
    } else if (isAction(node) && receivesFile(node)) {
      savesInPublic(node, ctx);
    }
  },
};
