import type { Node } from "web-tree-sitter";
import { REF } from "../../references.js";
import { type Names, type Rule, WITH_TEMPLATES } from "../../rule.js";
import { namedChildrenOf, operatorOf } from "../../syntax.js";
import { callOf, insertedInto, isConstantValue, isText, unwrap } from "../expressions.js";

/** Helpers that escape or clean what they are given, or that already give safe HTML. */
const ESCAPING = new Set([
  "h",
  "html_escape",
  "html_escape_once",
  "json_escape",
  "sanitize",
  "sanitize_css",
  "strip_tags",
  "escape_javascript",
  "j",
  "safe_join",
  "content_tag",
  "tag",
  "link_to",
  "image_tag",
  "render",
  "t",
  "translate",
  "to_i",
]);

/** Whether a value can go in a page without being escaped. */
function isSafeHtml(node: Node, names: Names): boolean {
  const n = unwrap(node);

  if (isConstantValue(n, names) || (n.type === "call" && ESCAPING.has(callOf(n).name ?? ""))) {
    return true;
  }

  if (n.type === "call" && callOf(n).name === "html_safe") {
    // Reported on its own.
    return true;
  }

  // '—' * depth: a constant text repeated.
  if (n.type === "binary" && operatorOf(n) === "*") {
    return namedChildrenOf(n)
      .slice(0, 1)
      .every((text) => isSafeHtml(text, names));
  }

  return isText(n, names) && insertedInto(n, names).every((inserted) => isSafeHtml(inserted, names));
}

/** The value that a call writes without escaping it: `raw(x)`, `x.html_safe`. */
function unescaped(node: Node): Node | undefined {
  if (node.type !== "call") {
    return undefined;
  }

  const { receiver, name, args } = callOf(node);

  if (name === "html_safe" && args.length === 0) {
    return receiver ?? undefined;
  }

  return receiver === null && name === "raw" && args.length === 1 ? args[0] : undefined;
}

export const railsNoUnescapedOutput: Rule = {
  definition: {
    id: "ruby:rails-no-unescaped-output",
    name: "HTML written without escaping should be reviewed",
    languages: WITH_TEMPLATES,
    type: "security-hotspot",
    severity: "major",
    tags: ["rails", "xss", "cwe-79"],
    enabledByDefault: true,
    effortMinutes: 15,
    description: "Reports `html_safe`, `raw` and the ERB tag `<%==` on a value that is not constant.",
    rationale:
      "Rails escapes what a view writes, and these three turn that off: a value that a user wrote can then run a script in the browser of whoever opens the page (CWE-79). The Rails guide says that `html_safe` performs no escaping, it is only an assertion that the text is safe.",
    exceptions:
      "Constant texts and values that go through `sanitize`, `h`, `safe_join`, `content_tag` or the translations are ignored, and so are the templates of plain text (`.text.erb`).",
    noncompliantExample: '"<b>#{user.name}</b>".html_safe',
    compliantExample: "tag.b(user.name)\nsanitize(article.body)",
    references: [REF.railsSafeStrings, REF.railsXss, REF.cwe79],
  },
  visit(node, ctx) {
    const value = unescaped(node);

    // A page of plain text, such as the text part of an email, must not be escaped.
    if (ctx.path.endsWith(".text.erb")) {
      return;
    }

    if (value && !isSafeHtml(value, ctx)) {
      ctx.report(node, "Check that users cannot write this value, or use sanitize or the tag helpers.");
    }
  },
};
