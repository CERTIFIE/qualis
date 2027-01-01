import type { Node, Parser } from "web-tree-sitter";
import { TASK_MARKER } from "@qualis/plugin-api";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { namedChildrenOf } from "../syntax.js";
import type { Comment } from "../tokens.js";
import { callOf } from "./expressions.js";

export const todoComment: Rule = {
  definition: {
    id: "ruby:todo-comment",
    name: "Task markers in comments should be tracked",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "info",
    tags: ["cwe-546"],
    enabledByDefault: true,
    effortMinutes: 0,
    description: "Reports comments containing `TODO`, `FIXME`, `XXX` or `HACK`.",
    rationale:
      "These markers show known gaps or defects left in the code. MITRE lists them as Suspicious Comment (CWE-546): the unfinished work should be tracked and completed, not forgotten.",
    noncompliantExample: "# TODO: retry when the connection drops\norder = Order.find(id)",
    compliantExample: "# Loads the order; the caller retries (issue #42).\norder = Order.find(id)",
    references: [REF.cwe546],
  },
  check(ctx) {
    for (const comment of ctx.comments) {
      const match = TASK_MARKER.exec(comment.text);

      if (!match) {
        continue;
      }

      const before = comment.text.slice(0, match.index).split("\n");
      const line = comment.startLine + before.length - 1;
      const column = (before.length === 1 ? comment.startColumn : 0) + (before.at(-1)?.length ?? 0) + 1;

      ctx.report(
        { startLine: line, startColumn: column, endLine: line, endColumn: column + match[0].length },
        `Complete the task associated with this "${match[0]}" comment.`,
      );
    }
  },
};

/** Statements that prose does not look like. */
const CODE_NODES = new Set([
  "assignment",
  "operator_assignment",
  "method",
  "singleton_method",
  "class",
  "module",
  "if",
  "unless",
  "case",
  "while",
  "begin",
]);

/** The arguments of a declaration written without parentheses, such as `has_many :orders, dependent: :destroy`. */
const DECLARED = new Set(["simple_symbol", "pair", "string", "lambda"]);

/**
 * Whether a statement read from a comment is code. Most English sentences are valid Ruby (`see the order` calls
 * `see`), so a call counts only when it has what no sentence has: an object before it, parentheses, symbols.
 */
function isCode(node: Node): boolean {
  if (CODE_NODES.has(node.type)) {
    return true;
  }

  if (node.type === "if_modifier" || node.type === "unless_modifier") {
    const body = node.childForFieldName("body");

    return body !== null && isCode(body);
  }

  if (node.type !== "call" || isSentence(node.text)) {
    return false;
  }

  const { receiver, name, args } = callOf(node);
  const hasParentheses = node.childForFieldName("arguments")?.child(0)?.type === "(";

  return (
    receiver !== null || (/^[a-z_]/.test(name ?? "") && (hasParentheses || args.some((a) => DECLARED.has(a.type))))
  );
}

/** Statements that go with code but that a comment may also say on its own: `return total`, `total`, `nil`. */
const isValue = (node: Node) =>
  !isSentence(node.text) && ["return", "identifier", "call", "integer", "string", "nil", "true"].includes(node.type);

/** Three words in a row, or a capital letter before another word: `Foo.bar loads it`, `See https://…`. */
const isSentence = (text: string) => /^[A-Z][a-z]* [a-z]|\b[A-Za-z]+ [a-z]+ [a-z]+/.test(text);

function parsesAsCode(parser: Parser, text: string): boolean {
  // `see https://…` reads as a call with an option.
  if (text.trim().length < 3 || text.includes("://")) {
    return false;
  }

  const tree = parser.parse(text);

  if (!tree) {
    return false;
  }

  try {
    const statements = namedChildrenOf(tree.rootNode);

    return !tree.rootNode.hasError && statements.some(isCode) && statements.every((n) => isCode(n) || isValue(n));
  } finally {
    tree.delete();
  }
}

/** Comments for the tools that read them: `# frozen_string_literal: true`, `# rubocop:disable`, `#!/usr/bin/env`. */
const DIRECTIVE = /^#(?:!|\s*(?:-\*-|[a-z_-]+:\S|(?:frozen_string_literal|encoding|coding|typed|qualis-ignore)\b))/;

type CommentBlock = { first: Comment; last: Comment; text: string };

/** The comments of a file, those on consecutive lines together; without directives and the ends of lines of code. */
function commentBlocks(comments: readonly Comment[], isAlone: (c: Comment) => boolean): CommentBlock[] {
  const blocks: CommentBlock[] = [];

  for (const c of comments.filter((comment) => !DIRECTIVE.test(comment.text) && isAlone(comment))) {
    const previous = blocks.at(-1);

    if (c.text.startsWith("=begin")) {
      blocks.push({ first: c, last: c, text: c.text.replace(/^=begin.*/, "").replace(/=end\s*$/, "") });
    } else if (previous?.last.text.startsWith("#") && previous.last.endLine === c.startLine - 1) {
      previous.last = c;
      previous.text += `\n${c.text.slice(1)}`;
    } else {
      blocks.push({ first: c, last: c, text: c.text.slice(1) });
    }
  }

  return blocks;
}

export const commentedOutCode: Rule = {
  definition: {
    id: "ruby:commented-out-code",
    name: "Commented-out code should be removed",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["unused", "cwe-1085"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports comments on lines of their own whose whole text is Ruby code: assignments, definitions, conditions, calls on an object.",
    rationale:
      "Commented-out code distracts readers and gets out of date, while version control already keeps the old versions. MITRE lists an excessive amount of it as a weakness (CWE-1085) and ISO/IEC 5055 (OMG ASCQM) measures it.",
    exceptions: "Comments that mix text and code, such as the examples of a documentation comment, are ignored.",
    noncompliantExample: "# total = order.lines.sum(&:price)\n# return total",
    compliantExample: "# Totals include VAT since 2024 (see ADR-12).",
    references: [REF.cwe1085, REF.omgAscqm],
  },
  check(ctx) {
    const isAlone = (c: Comment) => ctx.lines.lineText(c.startLine).slice(0, c.startColumn).trim() === "";

    for (const { first, last, text } of commentBlocks(ctx.comments, isAlone)) {
      if (parsesAsCode(ctx.parser, text)) {
        ctx.report(
          {
            startLine: first.startLine,
            startColumn: first.startColumn + 1,
            endLine: last.endLine,
            endColumn: ctx.lines.lineText(last.endLine).length + 1,
          },
          "Remove this commented-out code.",
        );
      }
    }
  },
};
