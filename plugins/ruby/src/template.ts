import { Markup, type LineIndex, type FileMeasures } from "@qualis/plugin-api";
import type { Comment } from "./tokens.js";

/** An ERB template read as Ruby. */
export interface Template {
  /** The Ruby code of the tags, each character at its own position; all the rest is blank. */
  ruby: string;
  /** The markup, with the code of the tags hidden. */
  markup: string;
  /** The comments of the template: `<%# … %>` and `<!-- … -->`. */
  comments: Comment[];
  /** How many tags hold code. */
  tags: number;
}

/** What starts a tag or a comment, `<%%` (a literal `<%`) first. */
const OPENING = /<%%|<%#|<%==|<%=|<%-|<%|<!--/g;
/** A tag that opens a block goes on in another one: no parenthesis can close around it. */
const OPENS_BLOCK = /(?:\bdo|\{)(?: ?\|[^|]*\|)?$/;

const blank = (text: string) => text.replaceAll(/[^\r\n]/g, " ");

/**
 * The code of a tag in place of the tag, as long as it. `<%== x %>`, which writes `x` without escaping it, becomes
 * the call it stands for, `raw(x)`.
 */
function codeOf(opening: string, tag: string): string {
  const closing = tag.endsWith("-%>") && tag !== "<%-%>" ? "-%>" : "%>";
  const code = tag.slice(opening.length, -closing.length);

  if (opening === "<%==" && !OPENS_BLOCK.test(code.trim())) {
    return `raw(${code})${";".padStart(closing.length - 1)}`;
  }

  return `${blank(opening)}${code}${";".padStart(closing.length)}`;
}

function commentAt(content: string, start: number, end: number, lines: LineIndex): Comment {
  const range = lines.range(start, end);

  return {
    text: content.slice(start, end),
    startLine: range.startLine,
    startColumn: range.startColumn - 1,
    endLine: range.endLine,
    endColumn: range.endColumn - 1,
  };
}

/** Reads the Ruby code of an ERB template. */
export function readTemplate(content: string, lines: LineIndex): Template {
  const comments: Comment[] = [];
  let ruby = "";
  let markup = "";
  let tags = 0;
  let position = 0;

  for (const match of content.matchAll(OPENING)) {
    const [opening] = match;

    // Inside what was already read, or the literal `<%`.
    if (match.index < position || opening === "<%%") {
      continue;
    }

    const isHtml = opening === "<!--";
    const closing = content.indexOf(isHtml ? "-->" : "%>", match.index + opening.length);

    if (closing < 0) {
      break;
    }

    const end = closing + (isHtml ? 3 : 2);

    // The code inside an HTML comment still runs: only its text is a comment, and its tags are read in their turn.
    if (isHtml) {
      comments.push(commentAt(content, match.index, end, lines));
      continue;
    }

    ruby += blank(content.slice(position, match.index));
    markup += content.slice(position, match.index) + Markup.hide(content.slice(match.index, end));
    position = end;

    if (opening === "<%#") {
      comments.push(commentAt(content, match.index, end, lines));
      ruby += blank(content.slice(match.index, end));
      continue;
    }

    tags++;
    ruby += codeOf(opening, content.slice(match.index, end));
  }

  const rest = content.slice(position);

  return { ruby: ruby + blank(rest), markup: markup + rest, comments, tags };
}

/** The lines of a template that hold something other than its comments. */
export function templateLines(content: string, comments: readonly Comment[], lines: LineIndex): Set<number> {
  const code = new Set<number>();
  const text = Array.from({ length: lines.lineCount }, (_, i) => lines.lineText(i + 1));

  for (const c of comments) {
    for (let line = c.startLine; line <= c.endLine; line++) {
      const old = text[line - 1] ?? "";
      const from = line === c.startLine ? c.startColumn : 0;
      const to = line === c.endLine ? c.endColumn : old.length;

      text[line - 1] = old.slice(0, from) + blank(old.slice(from, to)) + old.slice(to);
    }
  }

  text.forEach((line, i) => {
    if (line.trim() !== "") {
      code.add(i + 1);
    }
  });

  return code;
}

/** The measures of a template: markup has lines and statements (its tags), and the decisions of its Ruby code. */
export function templateMeasures(
  sizes: { lines: number; code: number; comment: number; tags: number },
  complexity: { cyclomatic: number; cognitive: number },
): FileMeasures {
  return {
    lines: sizes.lines,
    ncloc: sizes.code,
    commentLines: sizes.comment,
    functions: 0,
    classes: 0,
    statements: sizes.tags,
    complexity: complexity.cyclomatic,
    cognitiveComplexity: complexity.cognitive,
  };
}
