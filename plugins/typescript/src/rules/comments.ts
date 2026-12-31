import ts from "typescript";
import { TASK_MARKER, withoutCommentStars } from "@qualis/plugin-api";
import { syntaxErrors } from "../syntax-errors.js";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { LANGUAGES, type Rule, type RuleContext } from "./context.js";

export const todoComment: Rule = {
  definition: {
    id: "typescript:todo-comment",
    equivalents: { eslint: ["no-warning-comments"] },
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
    noncompliantExample: "// TODO handle the timeout",
    compliantExample: "// Timeout handled by the caller, see RetryPolicy.",
    references: [REF.cwe546],
  },
  check(ctx) {
    for (const comment of ctx.comments) {
      const match = TASK_MARKER.exec(comment.text);

      if (!match) {
        continue;
      }

      const offset = comment.pos + match.index;

      ctx.report(
        ctx.lines.range(offset, offset + match[0].length),
        `Complete the task associated with this "${match[0]}" comment.`,
      );
    }
  },
};

/** A block comment, or line comments that follow each other. */
interface CommentBlock {
  pos: number;
  end: number;
  text: string;
  single: boolean;
}

/** Groups adjacent single-line comments into blocks. */
function commentBlocks(ctx: RuleContext): CommentBlock[] {
  const blocks: CommentBlock[] = [];

  for (const c of ctx.comments) {
    if (c.kind === ts.SyntaxKind.MultiLineCommentTrivia) {
      const isDocumentation = c.text.startsWith("/**");

      if (!isDocumentation) {
        blocks.push({ pos: c.pos, end: c.end, text: withoutCommentStars(c.text.slice(2, -2)), single: false });
      }

      continue;
    }

    const body = c.text.slice(2);
    const last = blocks.at(-1);
    const adjacent =
      last?.single &&
      ctx.lines.lineOf(last.end) === c.startLine - 1 &&
      ctx.sf.text.slice(last.end, c.pos).trim() === "";

    if (last && adjacent) {
      last.end = c.end;
      last.text += "\n" + body;
    } else {
      blocks.push({ pos: c.pos, end: c.end, text: body, single: true });
    }
  }

  return blocks;
}

const CODE_HINT = /[;{}]|=>|\b(const|let|var|return|if|for|while|function|import|export|class)\b/;

/** True when the text parses as TypeScript statements that are more than bare words. */
function looksLikeCode(text: string): boolean {
  const trimmed = text.trim();

  if (trimmed.length < 3 || !CODE_HINT.test(trimmed)) {
    return false;
  }

  if (/^(eslint|prettier|istanbul|@ts-|tslint|jshint|global |qualis-)/.test(trimmed)) {
    return false;
  }

  const sf = ts.createSourceFile("comment.ts", trimmed, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);

  if (syntaxErrors(sf).length > 0 || sf.statements.length === 0) {
    return false;
  }

  // Prose such as "see foo" parses as expression statements of identifiers: require real code.
  return sf.statements.some((s) => {
    if (!ts.isExpressionStatement(s)) {
      return true;
    }

    const e = skipParens(s.expression);

    return (
      ts.isCallExpression(e) ||
      ts.isBinaryExpression(e) ||
      ts.isAwaitExpression(e) ||
      (ts.isPropertyAccessExpression(e) && /;\s*$/.test(trimmed))
    );
  });
}

export const commentedOutCode: Rule = {
  definition: {
    id: "typescript:commented-out-code",
    name: "Commented-out code should be removed",
    languages: LANGUAGES,
    type: "code-smell",
    severity: "minor",
    tags: ["unused", "cwe-1085"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports comment blocks whose content parses as code. JSDoc comments and tool directives are ignored.",
    rationale:
      "Commented-out code distracts readers, gets out of date and is not compiled or tested; version control already keeps old versions. MITRE lists an excessive volume of commented-out code as a maintainability weakness (CWE-1085) and ISO/IEC 5055 (OMG ASCQM) measures it.",
    noncompliantExample: "// const legacy = computeOld(order);\n// return legacy.total;",
    compliantExample: "// Totals include VAT since 2024 (see ADR-12).",
    references: [REF.cwe1085, REF.omgAscqm],
  },
  check(ctx) {
    for (const block of commentBlocks(ctx)) {
      if (looksLikeCode(block.text)) {
        ctx.report(ctx.lines.range(block.pos, block.end), "Remove this commented-out code.");
      }
    }
  },
};
