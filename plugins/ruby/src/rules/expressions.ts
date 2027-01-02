import type { Node } from "web-tree-sitter";
import type { Names } from "../rule.js";
import { contains, namedChildrenOf, walk } from "../syntax.js";

/** An expression without the parentheses around it. */
export function unwrap(node: Node): Node {
  let n = node;

  while (n.type === "parenthesized_statements") {
    const [inside, ...others] = namedChildrenOf(n);

    if (!inside || others.length > 0) {
      break;
    }

    n = inside;
  }

  return n;
}

/** The name of a constant without its modules: `MD5` of `Digest::MD5`. */
export function simpleName(node: Node | null | undefined): string | undefined {
  if (node?.type === "scope_resolution") {
    return node.childForFieldName("name")?.text;
  }

  return node?.type === "constant" ? node.text : undefined;
}

/** The full name of a constant, without the `::` that starts at the top: `OpenSSL::Cipher`. */
export const constantName = (node: Node | null | undefined): string | undefined =>
  node?.type === "scope_resolution" || node?.type === "constant" ? node.text.replace(/^::/, "") : undefined;

export type Call = { receiver: Node | null; name: string | undefined; args: Node[] };

/** The parts of a call; a bare name is a call without arguments, or a local variable. */
export function callOf(node: Node): Call {
  if (node.type === "identifier") {
    return { receiver: null, name: node.text, args: [] };
  }

  return {
    receiver: node.childForFieldName("receiver"),
    name: node.childForFieldName("method")?.text,
    args: namedChildrenOf(node.childForFieldName("arguments")),
  };
}

/** The arguments by position, without the options (`key: value`) and the block. */
export const positional = (args: readonly Node[]): Node[] =>
  args.filter((arg) => !["pair", "hash_splat_argument", "block_argument"].includes(arg.type));

/** The pairs among arguments, also those of a hash written with its braces. */
export const pairsOf = (args: readonly Node[]): Node[] =>
  args.flatMap((arg) => (arg.type === "hash" ? namedChildrenOf(arg) : [arg])).filter((arg) => arg.type === "pair");

/** The name of the key of a pair: `a` for `a: 1`, `:a => 1` and `"a" => 1`. */
export function keyOf(pair: Node): string | undefined {
  const key = pair.childForFieldName("key");

  switch (key?.type) {
    case "hash_key_symbol":
      return key.text;
    case "simple_symbol":
      return key.text.slice(1);
    case "string":
      return literalText(key);
    default:
      return undefined;
  }
}

/** The value given to an option. */
export const option = (args: readonly Node[], name: string): Node | undefined =>
  pairsOf(args)
    .find((pair) => keyOf(pair) === name)
    ?.childForFieldName("value") ?? undefined;

/** The text of a string literal; undefined when something is interpolated into it. */
export function literalText(node: Node): string | undefined {
  if (node.type === "chained_string") {
    const parts = namedChildrenOf(node).map(literalText);

    return parts.every((part) => part !== undefined) ? parts.join("") : undefined;
  }

  const parts = namedChildrenOf(node);

  if (node.type !== "string" || parts.some((part) => part.type === "interpolation")) {
    return undefined;
  }

  return parts.map((part) => part.text).join("");
}

/** The node that holds the parts of a text: the body of a heredoc, or the node itself. */
const textNode = (node: Node, names: Pick<Names, "heredocs">): Node =>
  node.type === "heredoc_beginning" ? (names.heredocs.get(node.id) ?? node) : node;

/** The body of each heredoc: they follow the line that announces them, in the same order. */
export function collectHeredocs(root: Node): Map<number, Node> {
  const beginnings: Node[] = [];
  const bodies = new Map<number, Node>();

  walk(root, (node) => {
    if (node.type === "heredoc_beginning") {
      beginnings.push(node);
    } else if (node.type === "heredoc_body") {
      const beginning = beginnings.shift();

      if (beginning) {
        bodies.set(beginning.id, node);
      }
    }
  });

  return bodies;
}

/** Pieces of a string expression in source order: literal text or an inserted expression. */
export type Piece = { text: string } | { inserted: Node };

const TEXTS = new Set(["string", "chained_string", "heredoc_beginning", "subshell"]);
const TEXT_PARTS = new Set(["string_content", "heredoc_content", "escape_sequence"]);

/** Whether an expression joins two others with `+`. */
const isAddition = (node: Node) => node.type === "binary" && node.childForFieldName("operator")?.type === "+";

/** Methods that give the same text, laid out differently or frozen. */
const SAME_TEXT = new Set(["freeze", "squish", "strip", "chomp", "dup", "strip_heredoc", "to_s"]);

/** The two sides of an addition. */
const operandsOf = (addition: Node): Node[] =>
  ["left", "right"].flatMap((side) => addition.childForFieldName(side) ?? []);

/** The pieces of a text built by interpolation or concatenation. */
export function piecesOf(node: Node, names: Pick<Names, "heredocs">): Piece[] {
  const n = unwrap(node);

  if (isAddition(n)) {
    return operandsOf(n).flatMap((operand) => piecesOf(operand, names));
  }

  if (isBuiltText(n, names)) {
    const { receiver } = callOf(n);

    return receiver ? piecesOf(receiver, names) : [];
  }

  if (!TEXTS.has(n.type)) {
    return [{ inserted: n }];
  }

  return namedChildrenOf(textNode(n, names)).flatMap((part): Piece[] => {
    if (TEXT_PARTS.has(part.type)) {
      return [{ text: part.text }];
    }

    if (part.type === "interpolation") {
      return namedChildrenOf(part).map((inserted) => ({ inserted }));
    }

    return part.type === "string" ? piecesOf(part, names) : [];
  });
}

/** `"…".squish`, `<<~SQL.freeze`: a text that a method only lays out. */
function isBuiltText(node: Node, names: Pick<Names, "heredocs">): boolean {
  if (node.type !== "call") {
    return false;
  }

  const { receiver, name, args } = callOf(node);

  return receiver !== null && args.length === 0 && SAME_TEXT.has(name ?? "") && isText(receiver, names);
}

/** Whether an expression is seen to be a text: a string, a heredoc, or a sum that holds one. */
export function isText(node: Node, names: Pick<Names, "heredocs">): boolean {
  const n = unwrap(node);

  if (isAddition(n)) {
    return operandsOf(n).some((operand) => isText(operand, names));
  }

  return TEXTS.has(n.type) || isBuiltText(n, names);
}

const LITERALS = new Set(["integer", "float", "true", "false", "nil", "simple_symbol", "character"]);

/**
 * Expressions that can only give a constant value: literals, constants (those the file sets to one, and any written
 * `LIKE_THIS`), and the texts and the conditionals made of them.
 */
export function isConstantValue(node: Node, names: Names): boolean {
  const n = unwrap(node);

  if (LITERALS.has(n.type)) {
    return true;
  }

  if (n.type === "constant" || n.type === "scope_resolution") {
    const name = simpleName(n) ?? "";

    return names.constants.has(name) || /^[A-Z][A-Z0-9_]+$/.test(name);
  }

  if (n.type === "conditional") {
    return ["consequence", "alternative"].every((branch) => {
      const value = n.childForFieldName(branch);

      return value !== null && isConstantValue(value, names);
    });
  }

  return isText(n, names) && insertedInto(n, names).every((inserted) => isConstantValue(inserted, names));
}

/** The expressions a text inserts. */
export const insertedInto = (node: Node, names: Pick<Names, "heredocs">): Node[] =>
  piecesOf(node, names).flatMap((piece) => ("inserted" in piece ? [piece.inserted] : []));

/** Names of the constants a file sets to a constant value, such as `TABLE = "orders".freeze`. */
export function collectConstants(root: Node, heredocs: ReadonlyMap<number, Node>): Set<string> {
  const constants = new Set<string>();

  walk(root, (node) => {
    const left = node.type === "assignment" ? node.childForFieldName("left") : null;
    const right = node.childForFieldName("right");

    if (left?.type === "constant" && right && isConstantValue(right, { constants, heredocs })) {
      constants.add(left.text);
    }
  });

  return constants;
}

/** Methods that give the value they are called on, or a part of it: what a user wrote stays what a user wrote. */
export const KEEPS_INPUT = new Set([
  "[]",
  "fetch",
  "require",
  "dig",
  "to_s",
  "to_str",
  "strip",
  "presence",
  "downcase",
  "upcase",
  "capitalize",
  "camelize",
  "classify",
  "singularize",
  "delete",
  "to_sym",
  "to_unsafe_h",
  "merge",
]);

/** Whether an expression is a request parameter as the user wrote it: `params[:url]`, `params.fetch(:a).strip`. */
export function isUserInput(node: Node): boolean {
  const n = unwrap(node);

  switch (n.type) {
    case "identifier":
      return n.text === "params";
    case "element_reference": {
      const object = n.childForFieldName("object");

      return object !== null && isUserInput(object);
    }
    case "call": {
      const { receiver, name } = callOf(n);

      return receiver !== null && KEEPS_INPUT.has(name ?? "") && isUserInput(receiver);
    }
    case "binary": {
      const isChoice = ["||", "or"].includes(n.childForFieldName("operator")?.type ?? "");

      return isChoice && namedChildrenOf(n).some(isUserInput);
    }
    case "conditional":
      return ["consequence", "alternative"].some((branch) => {
        const value = n.childForFieldName(branch);

        return value !== null && isUserInput(value);
      });
    default:
      return false;
  }
}

/** Whether a name or a path is made with a request parameter: interpolated, added, or joined to a folder. */
export function isBuiltFromInput(node: Node, names: Pick<Names, "heredocs">): boolean {
  const n = unwrap(node);

  if (isUserInput(n)) {
    return true;
  }

  if (isText(n, names)) {
    return insertedInto(n, names).some((inserted) => isBuiltFromInput(inserted, names));
  }

  if (n.type !== "call") {
    return false;
  }

  const { name, args } = callOf(n);

  return ["join", "expand_path"].includes(name ?? "") && args.some((arg) => isBuiltFromInput(arg, names));
}

/** Whether a call is one of Kernel: without receiver, or `Kernel.` itself. */
export const isKernelCall = ({ receiver }: Call): boolean =>
  receiver === null || receiver.type === "self" || constantName(receiver) === "Kernel";

/** Whether some code calls a method on nothing, as `raise` is. */
export const callsBare = (root: Node, name: string): boolean =>
  contains(root, (node) => {
    const { receiver, name: called } = callOf(node);

    return ["identifier", "call"].includes(node.type) && receiver === null && called === name;
  });
