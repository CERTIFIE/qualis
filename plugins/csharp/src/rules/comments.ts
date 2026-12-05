// Maintainability rules about comments: TODO markers and commented-out code.
import type { Parser } from "web-tree-sitter";
import { TASK_MARKER } from "@qualis/plugin-api";
import { REF } from "../references.js";
import { rangeOf, walk, type Comment } from "../syntax.js";
import { LANGUAGES } from "./context.js";
import type { Rule } from "./context.js";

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
      const column = (line === comment.startLine ? comment.node.startPosition.column : 0) + (before.length - before.lastIndexOf("\n") - 1) + 1;

      ctx.report({ startLine: line, startColumn: column, endLine: line, endColumn: column + match[0].length }, `Complete the task associated with this "${match[0]}" comment.`);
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

function parsesAsCode(parser: Parser, text: string): boolean {
  const trimmed = text.trim();

  if (trimmed.length < 3 || !CODE_HINT.test(trimmed)) {
    return false;
  }

  for (const wrapped of [`class __Q { void __M() { ${trimmed}\n} }`, `class __Q { ${trimmed}\n}`]) {
    const tree = parser.parse(wrapped);

    if (!tree) {
      continue;
    }

    try {
      if (tree.rootNode.hasError) {
        continue;
      }

      let found = false;

      walk(tree.rootNode, (n) => {
        if (found) {
          return false;
        }

        if (CODE_NODES.has(n.type) && !(n.type === "method_declaration" && n.childForFieldName("name")?.text === "__M")) {
          found = true;
        }

        return !found;
      });

      if (found) {
        return true;
      }
    } finally {
      tree.delete();
    }
  }

  return false;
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
    description: "Reports comment blocks whose content parses as C# statements or members. XML documentation comments (`///`) are ignored.",
    rationale:
      "Commented-out code distracts readers, gets out of date and is not compiled or tested; version control already keeps old versions. MITRE lists an excessive volume of commented-out code as a maintainability weakness (CWE-1085) and ISO/IEC 5055 (OMG ASCQM) measures it.",
    noncompliantExample: "// var total = order.Lines.Sum(l => l.Price);\n// return total;",
    compliantExample: "// Totals include VAT since 2024 (see ADR-12).",
    references: [REF.cwe1085, REF.omgAscqm],
  },
  check(ctx) {
    const blocks: { first: Comment; last: Comment; text: string }[] = [];

    for (const c of ctx.comments) {
      if (c.text.startsWith("///")) {
        continue;
      }

      if (c.text.startsWith("/*")) {
        blocks.push({ first: c, last: c, text: c.text.slice(2, -2).replace(/^\s*\*/gm, "") });
        continue;
      }

      const prev = blocks[blocks.length - 1];

      if (prev && prev.last.text.startsWith("//") && prev.last.endLine === c.startLine - 1) {
        prev.last = c;
        prev.text += "\n" + c.text.slice(2);
      } else {
        blocks.push({ first: c, last: c, text: c.text.slice(2) });
      }
    }

    for (const block of blocks) {
      if (parsesAsCode(ctx.parser, block.text)) {
        const start = rangeOf(block.first.node);
        const end = rangeOf(block.last.node);

        ctx.report({ startLine: start.startLine, startColumn: start.startColumn, endLine: end.endLine, endColumn: end.endColumn }, "Remove this commented-out code.");
      }
    }
  },
};
