import type { Node, Parser } from "web-tree-sitter";
import { TASK_MARKER, withoutCommentStars } from "@qualis/plugin-api";
import { REF } from "../references.js";
import { LANGUAGES, type Rule } from "../rule.js";
import { contains, rangeOf } from "../syntax.js";
import type { Comment } from "../tokens.js";

export const todoComment: Rule = {
  definition: {
    id: "csharp:todo-comment",
    name: "Task markers in comments should be tracked",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "info",
    tags: ["cwe-546"],
    enabledByDefault: true,
    effortMinutes: 0,
    description: "Reports comments containing `TODO`, `FIXME`, `XXX` or `HACK`.",
    rationale:
      "Such markers flag known gaps or defects that were left in the code. MITRE classifies them as Suspicious Comment (CWE-546): they point to unfinished work that should be tracked and resolved rather than forgotten.",
    noncompliantExample: "// TODO: retry when the connection drops\nvar order = repository.Load(id);",
    compliantExample: "// Loads the order; the caller retries (issue #42).\nvar order = repository.Load(id);",
    references: [REF.cwe546],
  },
  check(ctx) {
    for (const comment of ctx.comments) {
      const match = TASK_MARKER.exec(comment.text);

      if (!match) {
        continue;
      }

      const before = comment.text.slice(0, match.index);
      const line = comment.startLine + (before.match(/\n/g)?.length ?? 0);
      const column =
        (line === comment.startLine ? comment.node.startPosition.column : 0) +
        (before.length - before.lastIndexOf("\n") - 1) +
        1;

      ctx.report(
        { startLine: line, startColumn: column, endLine: line, endColumn: column + match[0].length },
        `Complete the task associated with this "${match[0]}" comment.`,
      );
    }
  },
};

const CODE_HINT = /[;{}]|=>/;

const CODE_NODES = new Set([
  "invocation_expression",
  "assignment_expression",
  "local_declaration_statement",
  "return_statement",
  "if_statement",
  "for_statement",
  "foreach_statement",
  "while_statement",
  "throw_statement",
  "using_statement",
  "object_creation_expression",
  "await_expression",
  "method_declaration",
  "field_declaration",
  "property_declaration",
]);

/** Whether a snippet wrapped in a class or in its method `__M` has code of its own. */
const isCode = (n: Node) =>
  CODE_NODES.has(n.type) && !(n.type === "method_declaration" && n.childForFieldName("name")?.text === "__M");

function parsesAsCode(parser: Parser, text: string): boolean {
  const trimmed = text.trim();

  if (trimmed.length < 3 || !CODE_HINT.test(trimmed)) {
    return false;
  }

  return [`class __Q { void __M() { ${trimmed}\n} }`, `class __Q { ${trimmed}\n}`].some((wrapped) => {
    const tree = parser.parse(wrapped);

    try {
      return tree !== null && !tree.rootNode.hasError && contains(tree.rootNode, isCode);
    } finally {
      tree?.delete();
    }
  });
}

type CommentBlock = { first: Comment; last: Comment; text: string };

/** The comments of a file, line comments on consecutive lines together; without XML documentation. */
function commentBlocks(comments: readonly Comment[]): CommentBlock[] {
  const blocks: CommentBlock[] = [];

  for (const c of comments.filter(({ text }) => !text.startsWith("///"))) {
    const prev = blocks.at(-1);

    if (c.text.startsWith("/*")) {
      blocks.push({ first: c, last: c, text: withoutCommentStars(c.text.slice(2, -2)) });
    } else if (prev?.last.text.startsWith("//") && prev.last.endLine === c.startLine - 1) {
      prev.last = c;
      prev.text += `\n${c.text.slice(2)}`;
    } else {
      blocks.push({ first: c, last: c, text: c.text.slice(2) });
    }
  }

  return blocks;
}

export const commentedOutCode: Rule = {
  definition: {
    id: "csharp:commented-out-code",
    name: "Commented-out code should be removed",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["unused", "cwe-1085"],
    enabledByDefault: true,
    effortMinutes: 5,
    description:
      "Reports comment blocks whose content parses as C# statements or members. XML documentation comments (`///`) are ignored.",
    rationale:
      "Commented-out code distracts readers, gets out of date and is not compiled or tested; version control already keeps old versions. MITRE lists an excessive volume of commented-out code as a maintainability weakness (CWE-1085) and ISO/IEC 5055 (OMG ASCQM) measures it.",
    noncompliantExample: "// var total = order.Lines.Sum(l => l.Price);\n// return total;",
    compliantExample: "// Totals include VAT since 2024 (see ADR-12).",
    references: [REF.cwe1085, REF.omgAscqm],
  },
  check(ctx) {
    for (const block of commentBlocks(ctx.comments)) {
      if (parsesAsCode(ctx.parser, block.text)) {
        const start = rangeOf(block.first.node);
        const end = rangeOf(block.last.node);

        ctx.report(
          {
            startLine: start.startLine,
            startColumn: start.startColumn,
            endLine: end.endLine,
            endColumn: end.endColumn,
          },
          "Remove this commented-out code.",
        );
      }
    }
  },
};
