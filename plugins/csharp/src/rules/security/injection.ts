// What a client writes in a request and the server uses as an address, a path or an expression.
import type { Node } from "web-tree-sitter";
import { WebAddress } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule } from "../../rule.js";
import { define } from "../define.js";
import { args, invocation, simpleName } from "../expressions.js";
import { bare, choosesSite, isDeclaredAs, isFromRequest, memberOf, nameOf, startOf } from "./request.js";

const CALLS = new Set(
  (
    "GetAsync GetStringAsync GetStreamAsync GetByteArrayAsync GetFromJsonAsync PostAsync PostAsJsonAsync PutAsync " +
    "PutAsJsonAsync PatchAsync PatchAsJsonAsync DeleteAsync DeleteFromJsonAsync DownloadString DownloadStringTaskAsync " +
    "DownloadData DownloadDataTaskAsync DownloadFile DownloadFileTaskAsync OpenRead UploadString"
  ).split(" "),
);

/** `client`, `_httpClient`, `new HttpClient()`, `factory.CreateClient()`: caches and repositories have a `GetAsync` too. */
function isClient(node: Node): boolean {
  const e = bare(node);

  if (e.type === "object_creation_expression") {
    return simpleName(e.childForFieldName("type"))?.endsWith("Client") ?? false;
  }

  const name = e.type === "invocation_expression" ? (invocation(e).name ?? "") : nameOf(e);

  return /client$|^_?http|^_?web$/i.test(name) || isDeclaredAs(e, "HttpClient");
}

/** The address a call or a new message sends a request to. */
export function requestedAddress(node: Node): Node | undefined {
  if (node.type === "object_creation_expression") {
    const type = simpleName(node.childForFieldName("type"));

    return type === "HttpRequestMessage" ? args(node)[1] : undefined;
  }

  const { receiver, name = "" } = node.type === "invocation_expression" ? invocation(node) : { receiver: null };

  if (!receiver) {
    return undefined;
  }

  const isRequest = simpleName(receiver) === "WebRequest" && name.startsWith("Create");

  return isRequest || (CALLS.has(name) && isClient(receiver)) ? args(node)[0] : undefined;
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
    noncompliantExample:
      'app.MapGet("/preview", async (string url, HttpClient client) => await client.GetStringAsync(url));',
    compliantExample:
      'app.MapGet("/preview", async (string id, HttpClient client) => await client.GetStringAsync($"https://cdn.example.com/{id}"));',
    references: [REF.owaspSsrf, REF.cwe918],
  }),
  visit(node, ctx) {
    const address = requestedAddress(node);

    if (address && choosesSite(address, ctx)) {
      ctx.report(address, "The request chooses this address; accept only the ones of a fixed list.");
    }
  },
};

export const noClearText: Rule = {
  definition: define("no-clear-text", {
    name: "Data should not travel in clear over HTTP",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description: "Reports calls and `Uri` objects with an address that starts with `http://` and is not local.",
    rationale:
      "Everybody on the way can read and change what is sent and received, passwords included (CWE-319). Use `https://`.",
    exceptions: "The addresses of the machine, of private networks and the ones reserved for examples are ignored.",
    noncompliantExample: 'var answer = await client.GetStringAsync("http://api.acme.io/login");',
    compliantExample: 'var answer = await client.GetStringAsync("https://api.acme.io/login");',
    references: [REF.owaspTls, REF.cwe319],
  }),
  visit(node, ctx) {
    const isUri = node.type === "object_creation_expression" && simpleName(node.childForFieldName("type")) === "Uri";
    const address = isUri ? args(node)[0] : requestedAddress(node);

    // `new Uri(…)` is reported by itself, also when a call receives it.
    if (
      address &&
      bare(address).type !== "object_creation_expression" &&
      WebAddress.isClearText(startOf(address, ctx))
    ) {
      ctx.report(address, "Use https: everybody on the way can read and change this data.");
    }
  },
};

const FILE_TYPES = new Set(["FileStream", "StreamReader", "StreamWriter", "FileInfo", "DirectoryInfo"]);

/** The path a call or an object opens, or a file an action sends. */
export function openedPath(node: Node): Node | undefined {
  if (node.type === "object_creation_expression") {
    return FILE_TYPES.has(simpleName(node.childForFieldName("type")) ?? "") ? args(node)[0] : undefined;
  }

  const { receiver, name } = node.type === "invocation_expression" ? invocation(node) : { receiver: null, name: "" };
  const isStatic = receiver !== null && /^(File|Directory)$/.test(nameOf(receiver));

  return (isStatic && name !== "Exists") || name === "PhysicalFile" ? args(node)[0] : undefined;
}

export const noPathTraversal: Rule = {
  definition: define("no-path-traversal", {
    equivalents: { dotnet: ["CA3003"] },
    name: "The client should not choose the file the server opens",
    type: "vulnerability",
    severity: "critical",
    tags: ["injection"],
    effortMinutes: 30,
    description: "Reports files opened, written or sent to the client with a path that comes from the request.",
    rationale:
      "A path such as `../../etc/passwd` leaves the folder it is joined to, so an attacker reads or writes any file the process can reach (CWE-22). Use `Path.GetFileName()`, or check that the full path starts with the folder.",
    exceptions: "A path the function checks, for example with `StartsWith`, is ignored.",
    noncompliantExample: 'app.MapGet("/file", (string name) => File.ReadAllText(Path.Combine("uploads", name)));',
    compliantExample:
      'app.MapGet("/file", (string name) => File.ReadAllText(Path.Combine("uploads", Path.GetFileName(name))));',
    references: [REF.owaspPathTraversal, REF.cwe22],
  }),
  visit(node, ctx) {
    const opened = openedPath(node);

    if (opened && isFromRequest(opened, ctx)) {
      ctx.report(opened, "The request chooses this path; use its base name, or check that it stays in the folder.");
    }
  },
};

const REDIRECTS = /^Redirect(Permanent|PreserveMethod|PermanentPreserveMethod)?$/;
const REDIRECTORS = /^(this|Response|Results|TypedResults)$/;

/** The address an answer sends the browser to. */
function destination(node: Node): Node | undefined {
  if (node.type === "object_creation_expression") {
    return simpleName(node.childForFieldName("type")) === "RedirectResult" ? args(node)[0] : undefined;
  }

  const { receiver, name = "" } = node.type === "invocation_expression" ? invocation(node) : { receiver: null };
  const isAnswer = !receiver || receiver.text === "this" || REDIRECTORS.test(nameOf(receiver));

  return REDIRECTS.test(name) && isAnswer ? args(node)[0] : undefined;
}

export const noOpenRedirect: Rule = {
  definition: define("no-open-redirect", {
    equivalents: { dotnet: ["CA3007"] },
    name: "The client should not choose where it is redirected",
    type: "vulnerability",
    severity: "major",
    tags: ["injection"],
    effortMinutes: 20,
    description: "Reports redirects to an address that comes from the request.",
    rationale:
      "A link to your site can then lead to a page that imitates it and asks for a password (CWE-601). Use `LocalRedirect()`, or check the address with `Url.IsLocalUrl()`.",
    exceptions: "An address whose site is fixed, or that the function compares with a list, is ignored.",
    noncompliantExample:
      "public class LoginController : Controller { public IActionResult Done(string next) { return Redirect(next); } }",
    compliantExample:
      "public class LoginController : Controller { public IActionResult Done(string next) { return LocalRedirect(next); } }",
    references: [REF.aspRedirects, REF.owaspRedirects, REF.cwe601],
  }),
  visit(node, ctx) {
    const address = destination(node);

    if (address && choosesSite(address, ctx)) {
      ctx.report(address, "The request chooses this address; accept only paths of the site or a fixed list.");
    }
  },
};

export const noRequestRegex: Rule = {
  definition: define("no-request-regex", {
    equivalents: { dotnet: ["CA3012"] },
    name: "The client should not write a regular expression",
    type: "vulnerability",
    severity: "major",
    tags: ["injection"],
    effortMinutes: 20,
    description: "Reports `Regex` objects made with something that comes from the request.",
    rationale:
      "A few characters are enough for an expression that keeps a thread busy for hours, and a few requests then stop the server (CWE-1333). Use `Regex.Escape()` first, or search the text without a regular expression.",
    noncompliantExample: 'app.MapGet("/search", (string q) => names.Where(new Regex(q).IsMatch));',
    compliantExample: 'app.MapGet("/search", (string q) => names.Where((n) => n.Contains(q)));',
    references: [REF.owaspRedos, REF.cwe1333],
  }),
  visit(node, ctx) {
    const { receiver, name } = node.type === "invocation_expression" ? invocation(node) : { receiver: null, name: "" };
    const isStatic = receiver !== null && simpleName(receiver) === "Regex" && name !== "Escape" && name !== "Unescape";
    const isCreated =
      node.type === "object_creation_expression" && simpleName(node.childForFieldName("type")) === "Regex";
    const source = isStatic ? args(node)[1] : isCreated && args(node)[0];

    if (source && isFromRequest(source, ctx)) {
      ctx.report(source, "The request writes this regular expression; escape the text or search without one.");
    }
  },
};

/** The value written in a page as HTML, without the escaping. */
function html(node: Node): Node | undefined {
  const values = args(node);

  if (node.type === "object_creation_expression") {
    return simpleName(node.childForFieldName("type")) === "HtmlString" ? values[0] : undefined;
  }

  const call = node.type === "invocation_expression" ? node.childForFieldName("function") : null;
  const name = call ? nameOf(call) : "";
  const owner = call && memberOf(call)?.object;

  if (name === "Raw" && owner && nameOf(owner) === "Html") {
    return values[0];
  }

  const isText = /^(Content|Text)$/.test(name) && /text\/html/.test(values[1]?.text ?? "");
  const isWritten = /^Write(Async)?$/.test(name) && /<[a-z!/]/i.test(values[0]?.text ?? "");

  return isText || (isWritten && owner && nameOf(owner) === "Response") ? values[0] : undefined;
}

export const noReflectedXss: Rule = {
  definition: define("no-reflected-xss", {
    equivalents: { dotnet: ["CA3002"] },
    name: "What a client sends should not be written in a page as HTML",
    type: "vulnerability",
    severity: "critical",
    tags: ["xss"],
    effortMinutes: 30,
    description:
      "Reports texts of the request given to `Html.Raw()`, `new HtmlString()`, `Content()` with the type `text/html`, or written in HTML with `Response.WriteAsync()`.",
    rationale:
      "A link with a script in its address runs that script in the browser of who opens it, with the session of the victim (CWE-79). Use a Razor view, which escapes the values, or `HtmlEncoder`.",
    noncompliantExample:
      'public class HiController : Controller { public IActionResult Hi(string name) { return Content($"<h1>Hi {name}</h1>", "text/html"); } }',
    compliantExample:
      "public class HiController : Controller { public IActionResult Hi(string name) { return View(model: name); } }",
    references: [REF.owaspXss, REF.cwe79],
  }),
  visit(node, ctx) {
    const value = html(node);

    if (value && isFromRequest(value, ctx)) {
      ctx.report(value, "This text of the request becomes HTML; escape it, use a template or answer with JSON.");
    }
  },
};
