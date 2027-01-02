// What a client writes in a request and the server uses as an address, a path, a query or code.
import ts from "typescript";
import { WebAddress } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import { resolveCallee } from "../callees.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { isAssignment, simpleName } from "../expressions.js";
import { methodCall } from "../values.js";
import { objectOf, optionOf } from "./options.js";
import { bare, isFromRequest, startOf } from "./request.js";

const CLIENTS = new Set("axios got needle superagent undici node-fetch cross-fetch ky http https request".split(" "));

/** The address a call sends a request to. */
export function requestedAddress(call: ts.CallExpression, ctx: RuleContext): ts.Expression | undefined {
  const [first] = call.arguments;
  const target = resolveCallee(call.expression, ctx);
  const callee = call.expression;
  const owner = ts.isPropertyAccessExpression(callee) ? callee.expression : callee;
  const module = target?.module ?? (ts.isIdentifier(owner) ? ctx.imports.get(owner.text)?.module : undefined);
  const isClient = CLIENTS.has(module ?? "") || (ts.isIdentifier(callee) && callee.text === "fetch");

  if (!isClient || !first) {
    return undefined;
  }

  const options = objectOf(first, ctx);

  return options ? optionOf(options, "url") : first;
}

export const noSsrf: Rule = {
  definition: define("no-ssrf", {
    name: "The client should not choose the address the server calls",
    type: "vulnerability",
    severity: "critical",
    tags: ["injection"],
    effortMinutes: 30,
    description: "Reports HTTP calls whose address comes from the request.",
    rationale:
      "The server can reach what the client cannot: internal services, the metadata of the cloud, the machine itself. With a free address an attacker reads them through the server (CWE-918). Accept only addresses of a fixed list.",
    exceptions: "An address whose site is fixed, or that the function compares with a list, is ignored.",
    noncompliantExample: "app.get('/preview', async (req, res) => { const page = await fetch(req.query.url); });",
    compliantExample:
      "app.get('/preview', async (req, res) => { const page = await fetch(`https://cdn.example.com/${req.query.id}`); });",
    references: [REF.owaspSsrf, REF.cwe918],
  }),
  visit(node, ctx) {
    const address = ts.isCallExpression(node) ? requestedAddress(node, ctx) : undefined;

    if (address && isFromRequest(address, ctx) && !WebAddress.fixesSite(startOf(address, ctx))) {
      ctx.report(address, "The request chooses this address; accept only the ones of a fixed list.");
    }
  },
};

const FS_MODULES = new Set(["fs", "fs/promises", "fs-extra", "graceful-fs"]);

/** The path a call opens, or a file it sends to the client. */
function openedPath(call: ts.CallExpression, ctx: RuleContext): ts.Expression | undefined {
  const target = resolveCallee(call.expression, ctx);
  const [first, second] = call.arguments;
  const callee = call.expression;
  const isPromises =
    ts.isPropertyAccessExpression(callee) &&
    ts.isPropertyAccessExpression(callee.expression) &&
    callee.expression.name.text === "promises";

  if (FS_MODULES.has(target?.module ?? "") || isPromises) {
    return first;
  }

  // With the option `root`, Express refuses the paths that leave the folder.
  const isSent = ["sendFile", "download"].includes(methodCall(call)?.name ?? "");

  return isSent && !optionOf(objectOf(second, ctx), "root") ? first : undefined;
}

export const noPathTraversal: Rule = {
  definition: define("no-path-traversal", {
    name: "The client should not choose the file the server opens",
    type: "vulnerability",
    severity: "critical",
    tags: ["injection"],
    effortMinutes: 30,
    description: "Reports files opened, written or sent to the client with a path that comes from the request.",
    rationale:
      "A path such as `../../etc/passwd` leaves the folder it is joined to, so an attacker reads or writes any file the process can reach (CWE-22). Use `path.basename()`, or check that the resolved path starts with the folder.",
    exceptions: "A path the function checks, for example with `startsWith`, is ignored.",
    noncompliantExample:
      'import fs from "node:fs";\napp.get("/file", (req, res) => { res.end(fs.readFileSync("uploads/" + req.query.name)); });',
    compliantExample:
      'import fs from "node:fs";\nimport path from "node:path";\napp.get("/file", (req, res) => { res.end(fs.readFileSync(path.join("uploads", path.basename(req.query.name)))); });',
    references: [REF.owaspPathTraversal, REF.cwe22],
  }),
  visit(node, ctx) {
    const opened = ts.isCallExpression(node) ? openedPath(node, ctx) : undefined;

    if (opened && isFromRequest(opened, ctx)) {
      ctx.report(opened, "The request chooses this path; use its base name, or check that it stays in the folder.");
    }
  },
};

/** What a call or `new` runs as code, or loads as a module. */
function executed(node: ts.CallExpression | ts.NewExpression, ctx: RuleContext): ts.Expression | undefined {
  const callee = node.expression;
  const isLoad = callee.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(callee) && callee.text === "require");

  return isLoad || resolveCallee(callee, ctx)?.module === "vm" ? node.arguments?.[0] : undefined;
}

export const noRequestCode: Rule = {
  definition: define("no-request-code", {
    name: "What a client sends should not be run as code",
    type: "vulnerability",
    severity: "blocker",
    tags: ["injection"],
    effortMinutes: 60,
    description: "Reports the `vm` module, `import()` and `require()` used on something that comes from the request.",
    rationale:
      "Who sends the request runs code in the server. The `vm` module is not a protection: the Node.js documentation says not to use it for code that is not trusted (CWE-94).",
    noncompliantExample:
      'import vm from "node:vm";\napp.post("/run", (req, res) => { res.json(vm.runInNewContext(req.body.code)); });',
    compliantExample:
      'import vm from "node:vm";\napp.post("/run", (req, res) => { res.json(vm.runInNewContext("1 + 1")); });',
    references: [REF.nodeVm, REF.cwe94],
  }),
  visit(node, ctx) {
    const code = ts.isCallExpression(node) || ts.isNewExpression(node) ? executed(node, ctx) : undefined;

    if (code && isFromRequest(code, ctx)) {
      ctx.report(code, "The request decides the code that runs here; choose it from a fixed list.");
    }
  },
};

const QUERIES = new Set(
  (
    "find findOne findOneAndUpdate findOneAndDelete findOneAndReplace updateOne updateMany deleteOne deleteMany " +
    "replaceOne countDocuments distinct exists"
  ).split(" "),
);

/** Whether a value is a part of the query string or of the body as it arrived, which can be an object. */
function canBeObject(node: ts.Expression, ctx: RuleContext): boolean {
  const e = bare(node);
  const isPart = ts.isIdentifier(e) || ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e);

  // The parameters of the path and the headers are always strings.
  return isPart && !/\b(params|headers)\b/.test(e.getText(ctx.sf)) && isFromRequest(e, ctx);
}

export const noNosqlInjection: Rule = {
  definition: define("no-nosql-injection", {
    name: "Objects of the request should not be used in a NoSQL query",
    type: "vulnerability",
    severity: "critical",
    tags: ["injection"],
    effortMinutes: 20,
    description:
      "Reports MongoDB and Mongoose filters that hold a value of the query string or of the body without converting it.",
    rationale:
      "The client can send an object instead of a text: with `?password[$ne]=x` the filter means “any password but x” and the check passes (CWE-943). Convert the value with `String()`, or validate the body with a schema.",
    noncompliantExample:
      "app.post('/login', async (req, res) => { const user = await users.findOne({ name: req.body.name }); });",
    compliantExample:
      "app.post('/login', async (req, res) => { const user = await users.findOne({ name: String(req.body.name) }); });",
    references: [REF.cwe943],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const filter = call && QUERIES.has(call.name) ? call.args[0] : undefined;

    if (!filter) {
      return;
    }

    const object = objectOf(filter, ctx);
    const values = (object?.properties ?? []).flatMap((p) => (ts.isPropertyAssignment(p) ? [p.initializer] : []));

    for (const value of object ? values : [filter]) {
      if (canBeObject(value, ctx)) {
        ctx.report(value, "The client can send an object here and change the query; convert the value with String().");
      }
    }
  },
};

const REDIRECTS = new Set(["redirect", "permanentRedirect"]);

/** The address a statement sends the browser to. */
function destination(node: ts.Node): ts.Expression | undefined {
  if (isAssignment(node)) {
    const isPlace =
      simpleName(node.left) === "location" ||
      (ts.isPropertyAccessExpression(node.left) &&
        node.left.name.text === "href" &&
        simpleName(node.left.expression) === "location");

    return isPlace ? node.right : undefined;
  }

  if (!ts.isCallExpression(node)) {
    return undefined;
  }

  const name = simpleName(node.expression) ?? "";

  if (REDIRECTS.has(name)) {
    // Express takes the status first: `redirect(302, url)`.
    return node.arguments.find((arg) => !ts.isNumericLiteral(arg));
  }

  const call = methodCall(node);
  const isPlace = call && simpleName(call.object) === "location" && ["assign", "replace"].includes(call.name);

  return isPlace ? call.args[0] : undefined;
}

export const noOpenRedirect: Rule = {
  definition: define("no-open-redirect", {
    name: "The client should not choose where it is redirected",
    type: "vulnerability",
    severity: "major",
    tags: ["injection"],
    effortMinutes: 20,
    description: "Reports redirects to an address that comes from the request or from the address of the page.",
    rationale:
      "A link to your site can then lead to a page that imitates it and asks for a password (CWE-601). Accept only paths of the site or addresses of a fixed list.",
    exceptions: "An address whose site is fixed, or that the function compares with a list, is ignored.",
    noncompliantExample: "app.get('/login', (req, res) => { res.redirect(req.query.next); });",
    compliantExample: "app.get('/login', (req, res) => { res.redirect(`/users/${req.query.id}`); });",
    references: [REF.owaspRedirects, REF.cwe601],
  }),
  visit(node, ctx) {
    const address = destination(node);

    if (address && isFromRequest(address, ctx) && !WebAddress.fixesSite(startOf(address, ctx))) {
      ctx.report(address, "The request chooses this address; accept only paths of the site or a fixed list.");
    }
  },
};

/** The key that decides which object a value is written in: `a` of `o[a][b] = value`. */
function writtenKey(node: ts.Node, ctx: RuleContext): ts.Expression | undefined {
  if (isAssignment(node) && ts.isElementAccessExpression(node.left)) {
    const holder = bare(node.left.expression);

    return ts.isElementAccessExpression(holder) ? holder.argumentExpression : undefined;
  }

  const call = methodCall(node);
  const isLodash = call && resolveCallee((node as ts.CallExpression).expression, ctx)?.module.startsWith("lodash");

  return isLodash && ["set", "setWith"].includes(call.name) ? call.args[1] : undefined;
}

export const noPrototypePollution: Rule = {
  definition: define("no-prototype-pollution", {
    name: "The client should not choose the keys of nested objects",
    type: "vulnerability",
    severity: "critical",
    tags: ["injection"],
    effortMinutes: 30,
    description:
      "Reports values written in `object[a][b]`, or with `set()` of Lodash, when the key comes from the request.",
    rationale:
      "With the key `__proto__` the value goes in the prototype that all the objects share, and can change the behaviour of the whole program (CWE-1321). Use a `Map`, or refuse `__proto__`, `constructor` and `prototype`.",
    noncompliantExample:
      "app.post('/set', (req, res) => { settings[req.body.group][req.body.key] = req.body.value; });",
    compliantExample:
      "app.post('/set', (req, res) => { settings.get(req.body.group).set(req.body.key, req.body.value); });",
    references: [REF.mdnPrototypePollution, REF.cwe1321],
  }),
  visit(node, ctx) {
    const key = writtenKey(node, ctx);

    if (key && isFromRequest(key, ctx)) {
      ctx.report(key, "With __proto__ as the key, this changes every object; use a Map or refuse that key.");
    }
  },
};

export const noRequestRegex: Rule = {
  definition: define("no-request-regex", {
    name: "The client should not write a regular expression",
    type: "vulnerability",
    severity: "major",
    tags: ["injection"],
    effortMinutes: 20,
    description: "Reports `RegExp` objects made with something that comes from the request.",
    rationale:
      "A few characters are enough for an expression that keeps the process busy for hours, and a server with one thread answers nobody else meanwhile (CWE-1333). Escape the text first, or search it without a regular expression.",
    noncompliantExample: "app.get('/search', (req, res) => { const match = new RegExp(req.query.q); });",
    compliantExample:
      "app.get('/search', (req, res) => { const match = names.filter((n) => n.includes(req.query.q)); });",
    references: [REF.owaspRedos, REF.cwe1333],
  }),
  visit(node, ctx) {
    const isCreated =
      (ts.isNewExpression(node) || ts.isCallExpression(node)) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === "RegExp";
    const source = isCreated ? node.arguments?.[0] : undefined;

    if (source && isFromRequest(source, ctx)) {
      ctx.report(source, "The request writes this regular expression; escape the text or search without one.");
    }
  },
};

/** Libraries that rebuild functions or any class from a text. */
const DESERIALIZERS: Readonly<Record<string, ReadonlySet<string>>> = {
  "node-serialize": new Set(["unserialize"]),
  funcster: new Set(["deepDeserialize"]),
  cryo: new Set(["parse"]),
  "serialize-to-js": new Set(["deserialize"]),
};

/** What is unsafe in a call that rebuilds an object from a text. */
function unsafeDeserialization(call: ts.CallExpression, ctx: RuleContext): string | undefined {
  const target = resolveCallee(call.expression, ctx);
  const [first] = call.arguments;

  if (!target || !first) {
    return undefined;
  }

  if (DESERIALIZERS[target.module]?.has(target.member)) {
    return `${target.member}() of ${target.module} can run code that is in the data; use JSON.parse().`;
  }

  if (target.module === "v8" && target.member === "deserialize" && isFromRequest(first, ctx)) {
    return "v8.deserialize() is not made for data of a client; use JSON.parse().";
  }

  const schema = optionOf(objectOf(call.arguments[1], ctx), "schema");

  return target.module === "js-yaml" && schema && /FULL|UNSAFE/.test(simpleName(schema) ?? "")
    ? "This schema rebuilds functions from the text; leave the default one."
    : undefined;
}

export const noUnsafeDeserialization: Rule = {
  definition: define("no-unsafe-deserialization", {
    name: "Data from outside should not be rebuilt as code",
    type: "vulnerability",
    severity: "critical",
    tags: ["injection"],
    effortMinutes: 30,
    description:
      "Reports `node-serialize`, `funcster`, `cryo` and `serialize-to-js`, the full schema of `js-yaml`, and `v8.deserialize()` on something that comes from the request.",
    rationale:
      "These libraries rebuild functions or objects of any class, so who writes the data can run code in the process (CWE-502). JSON holds only data.",
    noncompliantExample: 'import { unserialize } from "node-serialize";\nconst session = unserialize(cookie);',
    compliantExample: "const session = JSON.parse(cookie);",
    references: [REF.owaspDeserialization, REF.cwe502],
  }),
  visit(node, ctx) {
    const problem = ts.isCallExpression(node) ? unsafeDeserialization(node, ctx) : undefined;

    if (problem) {
      ctx.report(node, problem);
    }
  },
};
