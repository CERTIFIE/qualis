// The vectors of the encryption and the time of the regular expressions.
import type { Node } from "web-tree-sitter";
import { RegexRisk } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../../rule.js";
import { namedChildrenOf } from "../../syntax.js";
import { define } from "../define.js";
import { args, invocation, literalText, memberAssigned, simpleName } from "../expressions.js";
import { attributeName, bare, nameOf, scopeOf, textOf, valuesOf } from "./request.js";

/** Whether an empty array gets its bytes after: `RandomNumberGenerator.Fill(iv)`, `iv[0] = …`. */
const isFilledLater = (name: string, scope: Node) =>
  new RegExp(
    String.raw`(Fill|GetBytes|GetNonZeroBytes|NextBytes|Copy\w*|BlockCopy|Read\w*|Write\w*)\([^;]*\b${name}\b|\b${name}(\[|\.(CopyTo|AsSpan))`,
  ).test(scope.text);

/** Whether a value is the same at every run: a literal, or bytes that come from one. */
function isFixed(node: Node, ctx: RuleContext): boolean {
  const e = bare(node);

  switch (e.type) {
    case "array_creation_expression":
    case "implicit_array_creation_expression":
    case "initializer_expression":
    case "collection_expression":
      return true;
    case "invocation_expression":
      return (
        /^(GetBytes|From(Base64|Hex)String)$/.test(invocation(e).name ?? "") &&
        textOf(args(e)[0] ?? e, ctx) !== undefined
      );
    case "identifier":
      return isFixedName(e, ctx);
    default:
      return literalText(e) !== undefined;
  }
}

function isFixedName(name: Node, ctx: RuleContext): boolean {
  const local = valuesOf(name.text, scopeOf(name, ctx));
  const values = local.length > 0 ? local : valuesOf(name.text, ctx.root);
  const [only, ...others] = values;

  return only !== undefined && others.length === 0 && isFixed(only, ctx) && !isFilledLater(name.text, ctx.root);
}

/** The initialization vector a node gives to a cipher. */
function vectorOf(node: Node): Node | undefined {
  if (node.type === "assignment_expression") {
    return memberAssigned(node) === "IV" ? (node.childForFieldName("right") ?? undefined) : undefined;
  }

  const { receiver, name } = node.type === "invocation_expression" ? invocation(node) : { receiver: null, name: "" };

  if (name === "CreateEncryptor" || name === "EncryptCbc" || name === "EncryptCfb") {
    return args(node)[1];
  }

  return name === "Encrypt" && receiver && /gcm|ccm|chacha/i.test(nameOf(receiver)) ? args(node)[0] : undefined;
}

export const fixedIv: Rule = {
  definition: define("fixed-iv", {
    equivalents: { dotnet: ["CA5401"] },
    name: "The initialization vector should be different every time",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 20,
    description: "Reports ciphers used with an initialization vector written in the code.",
    rationale:
      "With the same key and vector, equal data gives equal results, and with GCM the key of the signature can be found (CWE-329). Use a random vector for every message and store it with the result.",
    noncompliantExample: "using var aes = Aes.Create();\naes.IV = new byte[16];",
    compliantExample: "using var aes = Aes.Create();\naes.GenerateIV();",
    references: [REF.symmetricIv, REF.cwe329],
  }),
  visit(node, ctx) {
    const vector = vectorOf(node);

    if (vector && isFixed(vector, ctx)) {
      ctx.report(vector, "Use a random vector for every message: this one is always the same.");
    }
  },
};

const MATCHERS = /^(IsMatch|Match|Matches|Replace|Split|Count|EnumerateMatches)$/;

/** The text of a regular expression and the other things given with it. */
function expressionOf(node: Node): { source: Node; others: Node[] } | undefined {
  const values = args(node);

  if (node.type === "attribute") {
    const isRegex = /^(RegularExpression|GeneratedRegex)$/.test(attributeName(node));
    const list = namedChildrenOf(node).find((c) => c.type === "attribute_argument_list");
    const [source, ...others] = isRegex ? namedChildrenOf(list).flatMap((a) => namedChildrenOf(a).slice(-1)) : [];

    return source && { source, others };
  }

  if (node.type === "invocation_expression") {
    const { receiver, name = "" } = invocation(node);
    const [, source, ...others] = receiver && simpleName(receiver) === "Regex" && MATCHERS.test(name) ? values : [];

    return source && { source, others };
  }

  const [source, ...others] = simpleName(node.childForFieldName("type")) === "Regex" ? values : [];

  return source && { source, others };
}

/** Whether an expression stops by itself: it has a time limit, or the engine that never goes back. */
const hasLimit = (others: readonly Node[]) =>
  others.some(
    (other) => /\bNonBacktracking\b|\bTimeSpan\b|timeout/i.test(other.text) || other.type === "integer_literal",
  );

export const slowRegex: Rule = {
  definition: define("slow-regex", {
    name: "A regular expression should not take an exponential time",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 30,
    description:
      "Reports regular expressions with a repetition inside another that can divide the same text in many ways, such as `(a+)+$`.",
    rationale:
      "When the text does not match, every way is tried, and each character more doubles the time: a few dozen are enough to block the process (CWE-1333). Write the expression so that only one way is possible.",
    exceptions: "Expressions with a timeout or with `RegexOptions.NonBacktracking` are ignored.",
    noncompliantExample: 'var isName = Regex.IsMatch(text, @"^(\\w+\\s?)*$");',
    compliantExample: 'var isName = Regex.IsMatch(text, @"^\\w+(\\s\\w+)*$");',
    references: [REF.regexPractices, REF.cwe1333],
  }),
  visit(node, ctx) {
    const isCandidate = ["attribute", "invocation_expression", "object_creation_expression"].includes(node.type);
    const { source, others = [] } = (isCandidate && expressionOf(node)) || {};
    const text = source && textOf(source, ctx);

    if (source && text !== undefined && !hasLimit(others) && RegexRisk.find(text) !== undefined) {
      ctx.report(
        source,
        "A text that does not match can keep this expression busy for hours; remove the double repetition.",
      );
    }
  },
};
