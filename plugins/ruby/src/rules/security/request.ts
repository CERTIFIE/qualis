// What comes from an HTTP request, and how far it goes in a method.
import type { Node } from "web-tree-sitter";
import { WebAddress } from "@qualis/plugin-api";
import type { Names } from "../../rule.js";
import { contains, namedChildrenOf, operatorOf, walk } from "../../syntax.js";
import {
  callOf,
  constantName,
  insertedInto,
  isText,
  isUserInput,
  KEEPS_INPUT,
  piecesOf,
  unwrap,
} from "../expressions.js";
import { bodyAround, codeOf } from "../values.js";

/** What `request` holds that the client writes. */
const FIELDS = new Set(
  "params query_parameters request_parameters headers query_string path fullpath original_url url body user_agent referer referrer raw_post env".split(
    " ",
  ),
);

/** Methods that give back what they receive in another form. */
const CONVERTS = new Set("URI String parse join expand_path unescape decode_www_form_component format".split(" "));

/** How many variables deep a value is followed. */
const MAX_DEPTH = 5;

/** `a` of `a = …` and the values it gets in a method. */
export function valuesOf(name: string, scope: Node): Node[] {
  const values: Node[] = [];

  walk(scope, (node) => {
    const left = node.type === "assignment" ? node.childForFieldName("left") : null;
    const right = node.childForFieldName("right");

    if (left?.text === name && right) {
      values.push(right);
    }
  });

  return values;
}

/** Names of methods that check or clean a value. */
const CHECKS = /valid|allow|permitted|safe|sanit|check|verify|assert|escape|encode|schema|^include\?$|^url_from$/i;
const COMPARISONS = /^(include|start_with|end_with|match|key|cover|member|casecmp|in)\?$/;

/** Whether the method looks at a value before using it. What the check does is not read: it gets the benefit of the doubt. */
function isChecked(value: Node): boolean {
  const code = codeOf(value);
  const isValue = (node: Node) => node.type === value.type && codeOf(node) === code;

  return contains(bodyAround(value), (node) => {
    if (node.type === "case") {
      return contains(node.childForFieldName("value") ?? node, isValue);
    }

    if (node.type === "binary" && ["=~", "!~"].includes(operatorOf(node) ?? "")) {
      return contains(node, isValue);
    }

    if (node.type !== "call") {
      return false;
    }

    const { receiver, name = "", args } = callOf(node);

    return (
      ((CHECKS.test(name) || COMPARISONS.test(name)) && args.some((arg) => contains(arg, isValue))) ||
      (COMPARISONS.test(name) && receiver !== null && contains(receiver, isValue))
    );
  });
}

/** `request.headers["X"]`, `request.fullpath`. */
function isRequestField(node: Node): boolean {
  const { receiver, name } = node.type === "call" ? callOf(node) : { receiver: null, name: "" };

  return receiver?.type === "identifier" && receiver.text === "request" && FIELDS.has(name ?? "");
}

/** The parts of an expression that go in its value. */
function partsOf(n: Node, names: Names): Node[] {
  if (isText(n, names)) {
    return insertedInto(n, names);
  }

  switch (n.type) {
    case "binary":
      return ["||", "+", "or"].includes(operatorOf(n) ?? "") ? namedChildrenOf(n) : [];
    case "conditional":
      return namedChildrenOf(n).slice(1);
    case "element_reference":
      return namedChildrenOf(n).slice(0, 1);
    case "call": {
      const { receiver, name = "", args } = callOf(n);

      return [...(receiver && KEEPS_INPUT.has(name) ? [receiver] : []), ...(CONVERTS.has(name) ? args : [])];
    }
    default:
      return [];
  }
}

/** Whether a value is, or is made with, something the client wrote in the request and nothing checked. */
export function isFromRequest(node: Node, names: Names, depth = 0): boolean {
  const n = unwrap(node);

  if (isUserInput(n) || isRequestField(n)) {
    return !isChecked(n);
  }

  if (n.type === "identifier") {
    const values = depth > MAX_DEPTH ? [] : valuesOf(n.text, bodyAround(n));

    return values.some((value) => isFromRequest(value, names, depth + 1)) && !isChecked(n);
  }

  return partsOf(n, names).some((part) => isFromRequest(part, names, depth));
}

/** What an expression starts with: the only value of a variable, what `URI(…)` receives. */
function beginningOf(n: Node): Node | undefined {
  if (n.type === "identifier") {
    const values = valuesOf(n.text, bodyAround(n));

    return values.length === 1 ? values[0] : undefined;
  }

  const { receiver, name, args } = n.type === "call" ? callOf(n) : { receiver: null, name: "", args: [] };
  const isAddress = name === "URI" || (name === "parse" && (constantName(receiver) ?? "").endsWith("URI"));

  return isAddress ? args[0] : undefined;
}

/** The text a value always starts with, and the expression that comes after it. */
export function startOf(node: Node, names: Names, depth = 0): { text: string; next?: Node } {
  let text = "";

  for (const piece of piecesOf(node, names)) {
    if ("text" in piece) {
      text += piece.text;
      continue;
    }

    const first = depth > MAX_DEPTH ? undefined : beginningOf(piece.inserted);
    const inner = first ? startOf(first, names, depth + 1) : { text: "", next: piece.inserted };

    text += inner.text;

    if (inner.next) {
      return { text, next: inner.next };
    }
  }

  return { text };
}

/** Whether the request can decide the site of an address, and not only what comes after a fixed one. */
export function choosesSite(address: Node, names: Names): boolean {
  const { text, next } = startOf(address, names);

  return (
    next !== undefined && isFromRequest(address, names) && isFromRequest(next, names) && !WebAddress.fixesSite(text)
  );
}
