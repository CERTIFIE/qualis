// What a server answers: pages, headers, cookies and errors.
import ts from "typescript";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { isAssignment, simpleName, stringValue } from "../expressions.js";
import { containsNode, methodCall } from "../values.js";
import { hasSpread, isFalse, isTrue, objectOf, optionOf } from "./options.js";
import { bare, isFromRequest } from "./request.js";

const RESPONSES = /^(res|response|reply)$/;

/** Whether an expression is the response of a handler, also after `status(500)` and the like. */
function isResponse(node: ts.Expression): boolean {
  const e = bare(node);
  const call = methodCall(e);

  return (ts.isIdentifier(e) && RESPONSES.test(e.text)) || (call !== undefined && isResponse(call.object));
}

/** The type of content set before a body in the same chain: `text` of `res.type("text").send(x)`. */
function declaredType(node: ts.Expression): string | undefined {
  const call = methodCall(bare(node));

  if (!call) {
    return undefined;
  }

  const isType = ["type", "contentType", "header", "set", "setHeader"].includes(call.name);

  return isType ? call.args.map((arg) => stringValue(arg) ?? "").join(" ") : declaredType(call.object);
}

const hasMarkup = (node: ts.Node, ctx: RuleContext) => /<[a-z!/]/i.test(node.getText(ctx.sf));

/** A whole object, which Express sends as JSON: `req.body`, and not a field of it. */
const isWholeObject = (node: ts.Expression) => /^(body|query|params|headers|cookies)$/.test(simpleName(node) ?? "");

export const noReflectedXss: Rule = {
  definition: define("no-reflected-xss", {
    name: "What a client sends should not be written in a page as HTML",
    type: "vulnerability",
    severity: "critical",
    tags: ["xss"],
    effortMinutes: 30,
    description:
      "Reports texts of the request sent with `res.send()`, or written in HTML with `res.write()` and `res.end()`.",
    rationale:
      "Express sends a text as HTML, so a link with a script in its address runs that script in the browser of who opens it, with the session of the victim (CWE-79). Use a template that escapes the values, or answer with JSON.",
    noncompliantExample: "app.get('/hi', (req, res) => { res.send('<h1>Hi ' + req.query.name + '</h1>'); });",
    compliantExample: "app.get('/hi', (req, res) => { res.render('hi', { name: req.query.name }); });",
    references: [REF.owaspXss, REF.cwe79],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const [body] = call?.args ?? [];

    if (!call || !body || !["send", "write", "end"].includes(call.name) || !isResponse(call.object)) {
      return;
    }

    const type = declaredType(call.object);
    const isPage = type === undefined ? call.name === "send" || hasMarkup(body, ctx) : /html/.test(type);

    if (isPage && !isWholeObject(bare(body)) && isFromRequest(body, ctx)) {
      ctx.report(body, "This text of the request becomes HTML; escape it, use a template or answer with JSON.");
    }
  },
};

const ORIGIN_HEADER = "access-control-allow-origin";

/** Whether the options of a CORS library, or none at all, accept every site. */
function opensCors(call: ts.CallExpression, ctx: RuleContext): boolean {
  const target = ts.isIdentifier(call.expression) ? ctx.imports.get(call.expression.text) : undefined;

  if (target?.module !== "cors" && target?.module !== "@koa/cors") {
    return false;
  }

  const [given] = call.arguments;
  const options = objectOf(given, ctx);
  const origin = optionOf(options, "origin");

  if (!given || (options && !origin && !hasSpread(options))) {
    return !options?.properties.some(ts.isShorthandPropertyAssignment);
  }

  return isTrue(origin) || (origin !== undefined && stringValue(origin) === "*");
}

/** `res.setHeader("Access-Control-Allow-Origin", "*")`, and the same pair in an object of headers. */
function opensHeader(node: ts.Node): boolean {
  const pair = ts.isCallExpression(node)
    ? node.arguments
    : ts.isPropertyAssignment(node) && [node.name, node.initializer];
  const [name, value] = (pair || []).map((part) => (ts.isStringLiteralLike(part) ? part.text : undefined));

  return name?.toLowerCase() === ORIGIN_HEADER && value === "*";
}

/** `res.setHeader("Access-Control-Allow-Origin", req.headers.origin)`: whoever asks is accepted. */
function repeatsOrigin(node: ts.Node, ctx: RuleContext): boolean {
  const [name, value] = ts.isCallExpression(node) ? node.arguments : [];

  return (
    stringValue(name)?.toLowerCase() === ORIGIN_HEADER &&
    value !== undefined &&
    /\borigin\b/i.test(value.getText(ctx.sf)) &&
    isFromRequest(value, ctx)
  );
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
    noncompliantExample: "res.setHeader('Access-Control-Allow-Origin', '*');",
    compliantExample: "res.setHeader('Access-Control-Allow-Origin', 'https://shop.example.com');",
    references: [REF.mdnCors, REF.cwe942],
  }),
  visit(node, ctx) {
    if (opensHeader(node) || repeatsOrigin(node, ctx) || (ts.isCallExpression(node) && opensCors(node, ctx))) {
      ctx.report(node, "Every site can read these answers; check that the data is public, or list the sites.");
    }
  },
};

const SESSION_COOKIE = /sess|^sid$|token|auth|jwt|login/i;

/** The flags that a cookie with these options does not have. */
function missingFlags(options: ts.ObjectLiteralExpression | undefined, isSession: boolean): string[] {
  return [["httpOnly", "HttpOnly"] as const, ["secure", "Secure"] as const].flatMap(([option, flag]) => {
    const value = optionOf(options, option);
    const isMissing = value === undefined && isSession && !(options && hasSpread(options));

    return isFalse(value) || isMissing ? [flag] : [];
  });
}

/** The cookie a call sets, with its options; undefined when the options are not known. */
function cookieOf(call: ts.CallExpression, ctx: RuleContext): { isSession: boolean; flags: string[] } | undefined {
  const method = methodCall(call);
  const isStore = method?.name === "set" && /^(cookies|cookieStore)$/.test(simpleName(method.object) ?? "");

  if (method?.name === "cookie" || method?.name === "setCookie" || isStore) {
    const [name, , given] = method.args;
    const options = objectOf(given, ctx);
    const isSession = SESSION_COOKIE.test(name ? (stringValue(name) ?? "") : "");

    return given && !options ? undefined : { isSession, flags: missingFlags(options, isSession) };
  }

  const target = ts.isIdentifier(call.expression) ? ctx.imports.get(call.expression.text) : undefined;

  // express-session sets HttpOnly by itself: only what is written as false counts.
  return target?.module === "express-session"
    ? {
        isSession: true,
        flags: missingFlags(objectOf(optionOf(objectOf(call.arguments[0], ctx), "cookie"), ctx), false),
      }
    : undefined;
}

export const insecureCookie: Rule = {
  definition: define("insecure-cookie", {
    name: "Session cookies should have the HttpOnly and Secure flags",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description:
      "Reports cookies with `httpOnly` or `secure` set to `false`, and cookies whose name says they hold a session or a token without these options.",
    rationale:
      "Without `HttpOnly` any script of the page can read the cookie (CWE-1004); without `Secure` the browser also sends it in clear (CWE-614). Who has the cookie has the session.",
    noncompliantExample: "res.cookie('session', id, { httpOnly: false });",
    compliantExample: "res.cookie('session', id, { httpOnly: true, secure: true });",
    references: [REF.mdnSetCookie, REF.cwe614, REF.cwe1004],
  }),
  visit(node, ctx) {
    const cookie = ts.isCallExpression(node) ? cookieOf(node, ctx) : undefined;

    if (cookie && cookie.flags.length > 0) {
      ctx.report(node, `Set ${cookie.flags.join(" and ")} on this cookie.`);
    }

    const isPageCookie = isAssignment(node) && node.left.getText(ctx.sf) === "document.cookie";
    const text = isPageCookie ? node.right.getText(ctx.sf).slice(1) : "";

    if (isPageCookie && SESSION_COOKIE.test(text.split("=", 1)[0] ?? "")) {
      ctx.report(node, "Set HttpOnly on this cookie, which only the server can do.");
    }
  },
};

/** The variable of the `catch`, or the parameter called `err`, whose details an expression gives. */
const isErrorDetail = (node: ts.Node): boolean =>
  (ts.isPropertyAccessExpression(node) && node.name.text === "stack") ||
  (ts.isIdentifier(node) &&
    /^(e|err|error|ex|exception)$/.test(node.text) &&
    !ts.isPropertyAccessExpression(node.parent) &&
    !(ts.isPropertyAssignment(node.parent) && node.parent.name === node));

export const exposedError: Rule = {
  definition: define("exposed-error", {
    name: "The details of an error should not be sent to the client",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 15,
    description:
      "Reports answers that hold the stack or the whole object of an error, and the `errorhandler` middleware used without a condition.",
    rationale:
      "The stack shows paths, versions and queries that help to prepare an attack (CWE-209). Write the details in the log and send a general message.",
    noncompliantExample: "app.use((err, req, res, next) => { res.status(500).send(err.stack); });",
    compliantExample:
      "app.use((err, req, res, next) => { log.error(err); res.status(500).send('Something went wrong'); });",
    references: [REF.owaspErrors, REF.cwe209],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const [body] = call && ["send", "json", "end", "write"].includes(call.name) ? call.args : [];

    if (call && body && isResponse(call.object) && containsNode(body, isErrorDetail)) {
      ctx.report(body, "This sends the details of the error to the client; log them and send a general message.");
    }

    const isHandler =
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      ctx.imports.get(node.expression.text)?.module === "errorhandler";

    if (isHandler && !ts.findAncestor(node, ts.isIfStatement)) {
      ctx.report(node, "This middleware shows the stack to everybody; use it only in development.");
    }
  },
};

const PUBLIC_FOLDER = /(^|[/\\])(public|static|www|wwwroot|htdocs)([/\\]|$)/i;

export const unrestrictedUpload: Rule = {
  definition: define("unrestricted-upload", {
    name: "Uploaded files should have a limit and stay out of the public folder",
    type: "security-hotspot",
    severity: "major",
    effortMinutes: 20,
    description:
      "Reports `multer` and `express-fileupload` without limits, and `multer` that saves the files in a folder served to everybody.",
    rationale:
      "Without limits a few requests fill the disk or the memory (CWE-770). A file saved in a public folder can be a page with a script, which the site then serves as its own (CWE-434).",
    noncompliantExample: "import multer from 'multer';\nconst upload = multer({ dest: 'public/uploads' });",
    compliantExample:
      "import multer from 'multer';\nconst upload = multer({ dest: 'uploads', limits: { fileSize: 1_000_000 } });",
    references: [REF.owaspUpload, REF.cwe434, REF.cwe770],
  }),
  visit(node, ctx) {
    const isCall = ts.isCallExpression(node) && ts.isIdentifier(node.expression);
    const module = isCall ? ctx.imports.get(simpleName(node.expression) ?? "")?.module : undefined;

    if (!isCall || (module !== "multer" && module !== "express-fileupload")) {
      return;
    }

    const [given] = node.arguments;
    const options = objectOf(given, ctx);

    if (PUBLIC_FOLDER.test(stringValue(optionOf(options, "dest")) ?? "")) {
      ctx.report(node, "These files are saved in a folder served to everybody; save them elsewhere.");
    }

    if (!given || (options && !hasSpread(options) && !optionOf(options, "limits"))) {
      ctx.report(node, "Set the limits of the uploads: their size and their number.");
    }
  },
};
