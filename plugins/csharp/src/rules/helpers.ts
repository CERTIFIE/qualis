// Syntax helpers shared by the C# rules: names, invocations, literals, constants and SQL text.
import type { Node } from "web-tree-sitter";
import { walk } from "../syntax.js";

/** Last simple name of a (possibly qualified or generic) type or member expression. */
export function simpleName(node: Node | null | undefined): string | undefined {
  if (!node) {
    return undefined;
  }

  switch (node.type) {
    case "identifier":
      return node.text;
    case "generic_name":
      return node.namedChildren[0]?.text;
    case "qualified_name":
      return simpleName(node.namedChildren[node.namedChildren.length - 1]);
    case "member_access_expression":
      return simpleName(node.childForFieldName("name"));
    case "alias_qualified_name":
      return simpleName(node.namedChildren[node.namedChildren.length - 1]);
    default:
      return undefined;
  }
}

/** `{receiver, name}` of an invocation such as `MD5.Create()` or `db.Database.ExecuteSqlRaw(...)`. */
export function invocation(node: Node): { receiver: Node | null; name: string | undefined } {
  const fn = node.childForFieldName("function");

  if (fn?.type === "member_access_expression") {
    return { receiver: fn.childForFieldName("expression"), name: simpleName(fn.childForFieldName("name")) };
  }

  return { receiver: null, name: simpleName(fn) };
}

export function args(node: Node): Node[] {
  const list = node.childForFieldName("arguments");

  return (list?.namedChildren ?? []).filter((a): a is Node => a?.type === "argument").map((a) => a.namedChildren[a.namedChildren.length - 1]!).filter(Boolean);
}

export const STRING_LITERALS = new Set(["string_literal", "verbatim_string_literal", "raw_string_literal"]);

export function literalText(node: Node): string | undefined {
  if (node.type === "string_literal" || node.type === "raw_string_literal") {
    return node.namedChildren.filter((c) => c?.type === "string_literal_content" || c?.type === "escape_sequence").map((c) => c!.text).join("");
  }

  if (node.type === "verbatim_string_literal") {
    return node.text.replace(/^@"/, "").replace(/"$/, "").replace(/""/g, "\"");
  }

  return undefined;
}

export function unwrap(node: Node): Node {
  let n = node;

  while (n.type === "parenthesized_expression" && n.namedChildren[0]) {
    n = n.namedChildren[0];
  }

  return n;
}

const NO_CONSTANTS: ReadonlySet<string> = new Set();

/** Names of `const` fields and local constants declared in a file. */
export function collectConstants(root: Node): Set<string> {
  const names = new Set<string>();

  walk(root, (node) => {
    if ((node.type === "field_declaration" || node.type === "local_declaration_statement") && node.children.some((c) => c?.type === "modifier" && c.text === "const")) {
      const declaration = node.namedChildren.find((c) => c?.type === "variable_declaration");

      for (const d of declaration?.namedChildren ?? []) {
        const name = d?.type === "variable_declarator" ? d.childForFieldName("name")?.text : undefined;

        if (name) {
          names.add(name);
        }
      }
    }
  });

  return names;
}

/**
 * Expressions that can only produce constant text: literals, `nameof`, constants
 * declared in the file (`Name` or `Type.Name`) and conditionals between them.
 */
function isConstantValue(node: Node, constants: ReadonlySet<string> = NO_CONSTANTS): boolean {
  const n = unwrap(node);

  if (STRING_LITERALS.has(n.type) || n.type === "integer_literal" || n.type === "real_literal" || n.type === "boolean_literal") {
    return true;
  }

  if (n.type === "interpolated_string_expression") {
    return isConstantString(n, constants);
  }

  if (n.type === "invocation_expression") {
    return invocation(n).name === "nameof";
  }

  if (n.type === "identifier") {
    return constants.has(n.text);
  }

  if (n.type === "member_access_expression") {
    const owner = n.childForFieldName("expression");

    return owner?.type === "identifier" && /^[A-Z]/.test(owner.text) && constants.has(simpleName(n) ?? "");
  }

  if (n.type === "conditional_expression") {
    return isConstantValue(n.childForFieldName("consequence")!, constants) && isConstantValue(n.childForFieldName("alternative")!, constants);
  }

  return false;
}

function isConstantString(node: Node, constants: ReadonlySet<string> = NO_CONSTANTS): boolean {
  const n = unwrap(node);

  if (STRING_LITERALS.has(n.type)) {
    return true;
  }

  if (n.type === "interpolated_string_expression") {
    return n.namedChildren
      .filter((c): c is Node => c?.type === "interpolation")
      .every((i) => i.namedChildren.filter((c) => c && c.type !== "interpolation_brace" && c.type !== "interpolation_alignment_clause" && c.type !== "interpolation_format_clause").every((c) => isConstantValue(c!, constants)));
  }

  if (n.type === "binary_expression" && n.childForFieldName("operator")?.type === "+") {
    return isConstantString(n.childForFieldName("left")!, constants) && isConstantString(n.childForFieldName("right")!, constants);
  }

  return false;
}

/** Pieces of a string expression in source order: literal text or an inserted expression. */
type Piece = { text: string } | { inserted: Node };

function pieces(node: Node, constants: ReadonlySet<string>, out: Piece[] = []): Piece[] {
  const n = unwrap(node);

  if (STRING_LITERALS.has(n.type)) {
    out.push({ text: literalText(n) ?? "" });
  } else if (n.type === "interpolated_string_expression") {
    for (const c of n.namedChildren) {
      if (!c) {
        continue;
      }

      if (c.type === "string_content" || c.type === "escape_sequence") {
        out.push({ text: c.text });
      } else if (c.type === "interpolation") {
        const expr = c.namedChildren.find((x) => x && x.type !== "interpolation_brace" && x.type !== "interpolation_alignment_clause" && x.type !== "interpolation_format_clause");

        if (expr) {
          out.push(isConstantValue(expr, constants) ? { text: "?" } : { inserted: expr });
        }
      }
    }
  } else if (n.type === "binary_expression" && n.childForFieldName("operator")?.type === "+") {
    pieces(n.childForFieldName("left")!, constants, out);
    pieces(n.childForFieldName("right")!, constants, out);
  } else if (isConstantValue(n, constants)) {
    out.push({ text: "?" });
  } else {
    out.push({ inserted: n });
  }

  return out;
}

export const SQL_START = /^\s*(select|insert|update|delete|merge|with|create|alter|drop|truncate|exec|execute|grant|revoke)\b/i;

/** Text that places the next inserted expression where SQL expects a data value. */
const VALUE_CONTEXT = /(=|<>|!=|<|>|\bin\s*\(|\blike|\bvalues\s*\(|\bbetween|\blimit|\boffset|\btop\s*\(?)\s*$/i;

export type SqlKind = "value" | "structure";

/**
 * Classifies a string expression used as SQL text: `value` when variable data is
 * inserted where a data value is expected (inside '...' or after an operator),
 * `structure` when only identifiers or fragments are inserted, undefined when the
 * text is constant or does not build SQL from expressions.
 */
export function classifySql(node: Node, constants: ReadonlySet<string> = NO_CONSTANTS): SqlKind | undefined {
  const n = unwrap(node);

  if (n.type !== "interpolated_string_expression" && !(n.type === "binary_expression" && n.childForFieldName("operator")?.type === "+")) {
    return undefined;
  }

  let before = "";
  let kind: SqlKind | undefined;

  for (const piece of pieces(n, constants)) {
    if ("text" in piece) {
      before += piece.text;
      continue;
    }

    const insideQuotes = (before.match(/'/g)?.length ?? 0) % 2 === 1;

    if (insideQuotes || VALUE_CONTEXT.test(before)) {
      return "value";
    }

    kind = "structure";
    before += "x";
  }

  return kind;
}

export function leadingText(node: Node): string {
  const first = pieces(node, NO_CONSTANTS)[0];

  return first && "text" in first ? first.text : "";
}

export function memberAssigned(node: Node): string | undefined {
  if (node.type !== "assignment_expression") {
    return undefined;
  }

  return simpleName(node.childForFieldName("left"));
}
