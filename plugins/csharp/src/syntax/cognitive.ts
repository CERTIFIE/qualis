// Cognitive complexity and maximum nesting depth of a function.
import type { Node } from "web-tree-sitter";
import { isFunction, sameNode, isElseIf, operatorOf } from "./decisions.js";

const LOGICAL = new Set(["&&", "||"]);

const isLogical = (node: Node | null) => node?.type === "binary_expression" && LOGICAL.has(operatorOf(node) ?? "");

function unwrapParent(node: Node): Node | null {
  let p = node.parent;

  while (p && p.type === "parenthesized_expression") {
    p = p.parent;
  }

  return p;
}

function logicalSequence(node: Node, ops: string[], members: Set<number>): void {
  let n: Node | null = node;

  while (n && n.type === "parenthesized_expression") {
    n = n.namedChildren[0] ?? null;
  }

  if (!n || !isLogical(n)) {
    return;
  }

  members.add(n.id);
  logicalSequence(n.childForFieldName("left")!, ops, members);
  ops.push(operatorOf(n)!);
  logicalSequence(n.childForFieldName("right")!, ops, members);
}

const LOOPS = new Set(["for_statement", "foreach_statement", "while_statement", "do_statement"]);

/** Cognitive complexity (G. A. Campbell) of a function or, with `stopAtFunctions`, of code outside functions. */
export function cognitiveComplexity(root: Node, ownName: string | undefined, stopAtFunctions = false): number {
  let total = 0;
  const counted = new Set<number>();

  const visit = (node: Node, nesting: number): void => {
    if (node.id !== root.id && isFunction(node)) {
      if (!stopAtFunctions) {
        for (const c of node.children) {
          if (c) {
            visit(c, nesting + 1);
          }
        }
      }

      return;
    }

    switch (node.type) {
      case "if_statement": {
        total += isElseIf(node) ? 1 : 1 + nesting;
        const condition = node.childForFieldName("condition");
        const consequence = node.childForFieldName("consequence");
        const alternative = node.childForFieldName("alternative");

        if (condition) {
          visit(condition, nesting);
        }

        if (consequence) {
          visit(consequence, nesting + 1);
        }

        if (alternative) {
          if (alternative.type === "if_statement") {
            visit(alternative, nesting);
          } else {
            total += 1;
            visit(alternative, nesting + 1);
          }
        }

        return;
      }
      case "conditional_expression":
      case "switch_statement":
      case "switch_expression":
      case "catch_clause":
        total += 1 + nesting;

        for (const c of node.children) {
          if (c) {
            visit(c, nesting + 1);
          }
        }

        return;
      case "goto_statement":
        total += 1;

        return;
      case "and_pattern":
      case "or_pattern":
        // Like && and ||: +1 for a sequence of the same combinator, +1 each time it changes.
        if (node.parent?.type !== "and_pattern" && node.parent?.type !== "or_pattern" && node.parent?.type !== "parenthesized_pattern") {
          const ops: string[] = [];
          const collect = (n: Node | null): void => {
            if (n?.type === "parenthesized_pattern") {
              return collect(n.namedChildren[0] ?? null);
            }

            if (n?.type !== "and_pattern" && n?.type !== "or_pattern") {
              return;
            }

            collect(n.namedChildren[0] ?? null);
            ops.push(n.type);
            collect(n.namedChildren[1] ?? null);
          };

          collect(node);
          total += 1;

          for (let i = 1; i < ops.length; i++) {
            if (ops[i] !== ops[i - 1]) {
              total += 1;
            }
          }
        }

        break;
      case "binary_expression":
        if (isLogical(node) && !counted.has(node.id) && !isLogical(unwrapParent(node))) {
          const ops: string[] = [];

          logicalSequence(node, ops, counted);
          total += 1;

          for (let i = 1; i < ops.length; i++) {
            if (ops[i] !== ops[i - 1]) {
              total += 1;
            }
          }
        }

        break;
      case "invocation_expression":
        if (ownName) {
          const fn = node.childForFieldName("function");
          const name =
            fn?.type === "identifier"
              ? fn.text
              : fn?.type === "member_access_expression" && fn.childForFieldName("expression")?.text === "this"
                ? fn.childForFieldName("name")?.text
                : undefined;

          if (name === ownName) {
            total += 1;
          }
        }

        break;
      default:
        if (LOOPS.has(node.type)) {
          total += 1 + nesting;
          const body = node.childForFieldName("body");

          for (const c of node.children) {
            if (c) {
              visit(c, sameNode(body, c) ? nesting + 1 : nesting);
            }
          }

          return;
        }
    }

    for (const c of node.children) {
      if (c) {
        visit(c, nesting);
      }
    }
  };

  for (const c of root.children) {
    if (c) {
      visit(c, 0);
    }
  }

  return total;
}

const NESTING = new Set(["if_statement", "for_statement", "foreach_statement", "while_statement", "do_statement", "switch_statement", "try_statement"]);

export function maxNestingDepth(fn: Node): number {
  let max = 0;
  const visit = (node: Node, depth: number) => {
    if (node.id !== fn.id && isFunction(node)) {
      return;
    }

    let next = depth;

    if (NESTING.has(node.type)) {
      if (!isElseIf(node)) {
        next = depth + 1;
      }

      max = Math.max(max, next);
    }

    for (const c of node.children) {
      if (c) {
        visit(c, next);
      }
    }
  };
  const body = fn.childForFieldName("body") ?? fn.childForFieldName("value");

  if (body) {
    visit(body, 0);
  }

  return max;
}
