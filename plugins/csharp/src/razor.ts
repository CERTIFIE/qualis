// The markup of Razor pages and components. Their C# code is hidden, and only the elements are read.
import {
  Accessibility,
  LineIndex,
  Markup,
  MARKUP_RULES,
  RuleRunner,
  Suppressions,
  type AnalyzeFileRequest,
  type CommentInfo,
  type FileAnalysis,
  type MarkupElement,
  type MarkupRuleId,
  type PluginIssue,
  type RuleImplementation,
} from "@qualis/plugin-api";

/** The language id of Razor pages and components. */
export const RAZOR = "razor";

interface RazorContext {
  content: string;
  elements: readonly MarkupElement[];
  report: (element: MarkupElement, message: string) => void;
}

interface Page {
  /** The page with its code hidden, each character at its own position. */
  markup: string;
  comments: (CommentInfo & { start: number; end: number })[];
  /** How many `@if`, `@for` and similar it has. */
  decisions: number;
  /** How many pieces of code it has. */
  expressions: number;
}

const COMMENT = /@\*[\s\S]*?\*@|<!--[\s\S]*?-->/y;
const CODE_BLOCK = /@(?:code|functions)\s*\{/y;
const DECISION = /@(?:if|for|foreach|while|switch)\s*(?=\()/y;
/** An attribute of Blazor, such as `@onclick="…"` and `@bind:event="…"`, which stays in place. */
const DIRECTIVE = /@[\w-]+(?::[\w-]+)?=/y;
const EXPRESSION = /@(?:await\s+)?[a-z_]\w*/iy;
const MEMBER = /\??\.[a-z_]\w*/iy;
const CLOSING: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

const matchAt = (pattern: RegExp, text: string, at: number): string | undefined => {
  pattern.lastIndex = at;

  return pattern.exec(text)?.[0];
};

/** Where the text in quotes that starts at a position ends. */
function afterText(text: string, start: number): number {
  const quote = text.charAt(start);
  let at = start + 1;

  while (at < text.length && text.charAt(at) !== quote) {
    at += text.charAt(at) === "\\" ? 2 : 1;
  }

  return at + 1;
}

/** Where what the bracket at a position opens ends, or the end of the text. */
function afterBrackets(text: string, start: number): number {
  const open = text.charAt(start);
  const close = CLOSING[open];
  let depth = 0;
  let at = start;

  while (at < text.length) {
    const char = text.charAt(at);

    if (char === '"' || (char === "'" && /^'(\\.|.)'/.test(text.slice(at, at + 4)))) {
      at = afterText(text, at);
      continue;
    }

    at++;

    if (char === open) {
      depth++;
    } else if (char === close && --depth === 0) {
      return at;
    }
  }

  return text.length;
}

/** Where an expression such as `@Model.Lines[0].Name` or `@Html.Raw(text)` ends. */
function afterExpression(text: string, start: number): number {
  let at = start + (matchAt(EXPRESSION, text, start) ?? "@").length;

  for (;;) {
    const member = matchAt(MEMBER, text, at);

    if (member !== undefined) {
      at += member.length;
    } else if (["(", "["].includes(text.charAt(at))) {
      at = afterBrackets(text, at);
    } else {
      return at;
    }
  }
}

/** Where the code that starts with the `@` of a position ends; the position itself when no code starts there. */
function afterCode(text: string, start: number): number {
  // `a@b.example` is an address, and `@@` is how Razor writes an @.
  if (/\w/.test(text.charAt(start - 1)) || text.charAt(start + 1) === "@" || matchAt(DIRECTIVE, text, start)) {
    return start;
  }

  const opening = matchAt(CODE_BLOCK, text, start) ?? matchAt(DECISION, text, start) ?? "@";
  const next = start + opening.length;

  if (opening !== "@" || text.charAt(next) === "(") {
    return afterBrackets(text, opening.endsWith("{") ? next - 1 : next);
  }

  return matchAt(EXPRESSION, text, start) ? afterExpression(text, start) : start;
}

/** Reads a Razor page: hides its code and its comments. */
function readPage(content: string, lines: LineIndex): Page {
  const page: Page = { markup: "", comments: [], decisions: 0, expressions: 0 };
  let written = 0;
  let at = 0;

  const hide = (end: number) => {
    page.markup += content.slice(written, at) + Markup.hide(content.slice(at, end));
    written = end;
    at = end;
  };

  while (at < content.length) {
    const comment = matchAt(COMMENT, content, at);

    if (comment !== undefined) {
      const { startLine, endLine } = lines.range(at, at + comment.length);

      page.comments.push({ startLine, endLine, text: comment, start: at, end: at + comment.length });
      hide(at + comment.length);
      continue;
    }

    const end = content.charAt(at) === "@" ? afterCode(content, at) : at;

    if (end > at) {
      page.decisions += matchAt(DECISION, content, at) === undefined ? 0 : 1;
      page.expressions++;
      hide(end);
    } else {
      at += content.startsWith("@@", at) ? 2 : 1;
    }
  }

  page.markup += content.slice(written);

  return page;
}

/** A field that a helper of MVC makes a label for: `@Html.LabelFor(m => m.Email)`, `@Html.Label("Email")`. */
const HELPER_LABEL = /\bHtml\.Label(?:For)?\(\s*(?:\w+\s*=>\s*\w+\.([\w.]+)|"([^"]+)")/g;

/** Whether a helper of the page makes the label of a field; the ids have `_` in place of the dots. */
function hasHelperLabel({ attributes }: MarkupElement, content: string): boolean {
  const id = attributes.get("id");
  const labels = [...content.matchAll(HELPER_LABEL)].map(([, member, name]) => member ?? name);

  return id !== undefined && labels.some((label) => label?.replaceAll(".", "_") === id);
}

/** The rules about the elements of a page, on Razor. */
export const MARKUP = (Object.keys(MARKUP_RULES) as MarkupRuleId[]).map(
  (id): RuleImplementation<never, RazorContext> => ({
    definition: { ...MARKUP_RULES[id], id: `csharp:${id}`, languages: [RAZOR] },
    check({ content, elements, report }) {
      for (const { element, message } of new Accessibility(elements).problems(id)) {
        if (id !== "field-without-label" || !hasHelperLabel(element, content)) {
          report(element, message);
        }
      }
    },
  }),
);

/** The lines that hold something other than comments. */
function codeLines(content: string, comments: Page["comments"], lines: LineIndex): number[] {
  let text = content;

  for (const { start, end } of comments) {
    text = text.slice(0, start) + text.slice(start, end).replaceAll(/[^\r\n]/g, " ") + text.slice(end);
  }

  const withoutComments = new LineIndex(text);

  return Array.from({ length: lines.lineCount }, (_, i) => i + 1).filter(
    (line) => withoutComments.lineText(line).trim() !== "",
  );
}

/** Analyses a Razor page or component: its elements, its lines and its decisions. */
export function analyzeRazor({ content, rules }: AnalyzeFileRequest): FileAnalysis {
  const lines = new LineIndex(content);
  const page = readPage(content, lines);
  const elements = Markup.read(page.markup, lines);
  const suppressions = Suppressions.parse(page.comments);
  const code = codeLines(content, page.comments, lines);
  const issues: PluginIssue[] = [];
  const diagnostics = new RuleRunner(MARKUP).run(
    rules,
    ({ definition: { id } }) => ({
      content,
      elements,
      report: ({ range }, message) => {
        if (!suppressions.isSuppressed(id, range.startLine)) {
          issues.push({ ruleId: id, message, range });
        }
      },
    }),
    () => undefined,
  );

  return {
    issues,
    measures: {
      lines: lines.lineCount,
      ncloc: code.length,
      commentLines: new Set(page.comments.flatMap((c) => linesBetween(c.startLine, c.endLine))).size,
      functions: 0,
      classes: 0,
      statements: page.expressions,
      complexity: page.decisions,
      cognitiveComplexity: page.decisions,
    },
    codeLines: code,
    // Coverage tools for .NET do not follow the pages: nothing in them is a line to cover.
    executableLines: [],
    diagnostics,
  };
}

const linesBetween = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
