// The addresses a program calls and the expressions it searches with.
import type { Node } from "web-tree-sitter";
import { RegexRisk, WebAddress } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule } from "../../rule.js";
import { namedChildrenOf } from "../../syntax.js";
import { define } from "../define.js";
import { callOf, constantName, literalText, option } from "../expressions.js";
import { choosesSite, isFromRequest, startOf } from "./request.js";

const CLIENTS =
  /^(Net::HTTP(::(Get|Post|Put|Patch|Delete|Head))?|URI|HTTParty|Faraday|RestClient|Excon|Typhoeus|HTTP|HTTPX|Curl)$/;
const CALLS = new Set(
  "get post put patch delete head request start new open get_response get_print post_form read".split(" "),
);

/** The address a call sends a request to. */
function requestedAddress(node: Node): Node | undefined {
  const { receiver, name = "", args } = node.type === "call" ? callOf(node) : { receiver: null, args: [] };

  if (!CALLS.has(name) || !CLIENTS.test(constantName(receiver) ?? "")) {
    return undefined;
  }

  const [first] = args;

  return first && ["pair", "hash"].includes(first.type) ? option(args, "url") : first;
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
    noncompliantExample: "page = Net::HTTP.get(URI(params[:url]))",
    compliantExample: 'page = Net::HTTP.get(URI("https://cdn.example.com/#{params[:id]}"))',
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
    description: "Reports calls and `URI` objects with an address that starts with `http://` and is not local.",
    rationale:
      "Everybody on the way can read and change what is sent and received, passwords included (CWE-319). Use `https://`.",
    exceptions: "The addresses of the machine, of private networks and the ones reserved for examples are ignored.",
    noncompliantExample: 'answer = HTTParty.get("http://api.acme.io/login")',
    compliantExample: 'answer = HTTParty.get("https://api.acme.io/login")',
    references: [REF.owaspTls, REF.cwe319],
  }),
  visit(node, ctx) {
    const { receiver, name, args } = node.type === "call" ? callOf(node) : { receiver: null, name: "", args: [] };
    const isAddress =
      (name === "URI" && receiver === null) ||
      name === "base_uri" ||
      (name === "parse" && constantName(receiver) === "URI");
    const address = isAddress ? args[0] : requestedAddress(node);

    // `URI(…)` is reported by itself, also when a call receives it.
    if (address && address.type !== "call" && WebAddress.isClearText(startOf(address, ctx).text)) {
      ctx.report(address, "Use https: everybody on the way can read and change this data.");
    }
  },
};

/** What `Regexp.new(…)` and its aliases make an expression from. */
function regexSource(node: Node): Node | undefined {
  const { receiver, name = "", args } = node.type === "call" ? callOf(node) : { receiver: null, args: [] };

  return constantName(receiver) === "Regexp" && /^(new|compile)$/.test(name) ? args[0] : undefined;
}

/** The expressions inserted in `/…#{a}…/`. */
const insertedIn = (regex: Node) =>
  namedChildrenOf(regex)
    .filter((part) => part.type === "interpolation")
    .flatMap(namedChildrenOf);

export const noRequestRegex: Rule = {
  definition: define("no-request-regex", {
    name: "The client should not write a regular expression",
    type: "vulnerability",
    severity: "major",
    tags: ["injection"],
    effortMinutes: 20,
    description: "Reports regular expressions made with something that comes from the request.",
    rationale:
      "A few characters are enough for an expression that keeps a process busy for hours, and a few requests then stop the server (CWE-1333). Use `Regexp.escape`, or search the text without a regular expression.",
    noncompliantExample: "found = names.grep(/#{params[:q]}/)",
    compliantExample: "found = names.select { |name| name.include?(params[:q]) }",
    references: [REF.owaspRedos, REF.cwe1333],
  }),
  visit(node, ctx) {
    const sources = node.type === "regex" ? insertedIn(node) : [regexSource(node) ?? []].flat();

    for (const source of sources) {
      if (isFromRequest(source, ctx)) {
        ctx.report(source, "The request writes this regular expression; escape the text or search without one.");
      }
    }
  },
};

/** The text of a regular expression; undefined when something is inserted in it. */
function expressionOf(node: Node): string | undefined {
  if (node.type === "regex") {
    return insertedIn(node).length > 0 ? undefined : node.text.slice(1, node.text.lastIndexOf("/"));
  }

  const source = regexSource(node);

  return source && literalText(source);
}

export const slowRegex: Rule = {
  definition: define("slow-regex", {
    name: "A regular expression should not take an exponential time",
    type: "vulnerability",
    severity: "minor",
    effortMinutes: 30,
    description:
      "Reports regular expressions with a repetition inside another that can divide the same text in many ways, such as `(a+)+$`.",
    rationale:
      "When the text does not match, every way is tried, and each character more doubles the time: a few dozen are enough to block the process (CWE-1333). Ruby 3.2 and later avoid it for most expressions, but not for those with a reference or a look-around. Write the expression so that only one way is possible.",
    noncompliantExample: "is_name = /\\A(\\w+\\s?)*\\z/.match?(text)",
    compliantExample: "is_name = /\\A\\w+(\\s\\w+)*\\z/.match?(text)",
    references: [REF.rubyRegex, REF.owaspRedos, REF.cwe1333],
  }),
  visit(node, ctx) {
    const source = expressionOf(node);

    if (source !== undefined && RegexRisk.find(source) !== undefined) {
      ctx.report(
        node,
        "A text that does not match can keep this expression busy for hours; remove the double repetition.",
      );
    }
  },
};
