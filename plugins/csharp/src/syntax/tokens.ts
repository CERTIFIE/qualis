// Halstead operands/operators and the token stream used by the duplication detector.
import type { Node } from "web-tree-sitter";
import { HalsteadCounter, type CpdToken, type HalsteadCounts } from "@qualis/plugin-api";

const OPERANDS = new Set([
  "identifier",
  "integer_literal",
  "real_literal",
  "boolean_literal",
  "null_literal",
  "character_literal",
  "string_literal",
  "verbatim_string_literal",
  "raw_string_literal",
  "string_content",
  "this",
  "base",
  "true",
  "false",
  "null",
]);

const IGNORED = new Set([")", "]", "}"]);

export function halstead(leaves: Node[]): HalsteadCounts {
  const counter = new HalsteadCounter();

  for (const leaf of leaves) {
    if (IGNORED.has(leaf.type)) {
      continue;
    }

    if (OPERANDS.has(leaf.type)) {
      counter.operand(leaf.text);
    } else {
      counter.operator(leaf.text);
    }
  }

  return counter.counts();
}

/** Tokens for duplication detection; `using` directives are skipped. */
export function cpdTokens(leaves: Node[]): CpdToken[] {
  const out: CpdToken[] = [];

  for (const leaf of leaves) {
    let skip = false;

    for (let p = leaf.parent; p; p = p.parent) {
      if (p.type === "using_directive" || p.type === "extern_alias_directive") {
        skip = true;
        break;
      }

      if (p.type.endsWith("_declaration") || p.type === "compilation_unit") {
        break;
      }
    }

    if (!skip) {
      out.push({ image: leaf.text, startLine: leaf.startPosition.row + 1, endLine: leaf.endPosition.row + 1 });
    }
  }

  return out;
}
