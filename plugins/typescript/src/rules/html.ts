import ts from "typescript";
import { skipParens } from "../syntax.js";
import { REF } from "../references.js";
import { constantStringValue } from "./constants.js";
import { LANGUAGES, type Rule } from "./context.js";
import { isConstantString, propertyNameText } from "./expressions.js";

const isAssignmentOrAppend = (node: ts.BinaryExpression) =>
  node.operatorToken.kind === ts.SyntaxKind.EqualsToken || node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken;

/** What is wrong with an assignment to `innerHTML` or `outerHTML`. */
function assignmentProblem(node: ts.BinaryExpression): string | undefined {
  const name = ts.isPropertyAccessExpression(node.left) ? node.left.name.text : undefined;

  if ((name !== "innerHTML" && name !== "outerHTML") || !isAssignmentOrAppend(node) || isConstantString(node.right)) {
    return undefined;
  }

  return `Do not assign variable data to ${name}; use textContent or sanitize the HTML.`;
}

/** What is wrong with a call that writes HTML. */
function callProblem({ expression: callee, arguments: args }: ts.CallExpression): string | undefined {
  if (!ts.isPropertyAccessExpression(callee)) {
    return undefined;
  }

  const name = callee.name.text;

  if (name === "insertAdjacentHTML") {
    return args[1] && !isConstantString(args[1])
      ? "Do not pass variable data to insertAdjacentHTML(); use insertAdjacentText() or sanitize the HTML."
      : undefined;
  }

  const writes =
    (name === "write" || name === "writeln") &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === "document";

  return writes && !args.every(isConstantString) ? `Do not pass variable data to document.${name}().` : undefined;
}

export const noUnsafeHtmlSink: Rule = {
  definition: {
    id: "typescript:no-unsafe-html-sink",
    name: "Variable data should not be written to HTML sinks",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "major",
    tags: ["xss", "dom", "cwe-79"],
    enabledByDefault: true,
    effortMinutes: 20,
    description:
      "Reports non-constant values assigned to `innerHTML` or `outerHTML`, or passed to `document.write()`, `document.writeln()` or `insertAdjacentHTML()`. The React `dangerouslySetInnerHTML` attribute is covered by the security hotspot `typescript:dangerous-html-review`.",
    rationale:
      "These APIs parse their input as HTML, so markup or script contained in the data is rendered and executed. MDN documents the cross-site scripting risk in the security considerations of `innerHTML`, `document.write()` and `insertAdjacentHTML()`; the OWASP XSS and DOM based XSS Prevention Cheat Sheets list them as dangerous sinks and recommend safe sinks such as `textContent`. The weakness is cross-site scripting (CWE-79).",
    noncompliantExample: "element.innerHTML = comment.body;",
    compliantExample: "element.textContent = comment.body;",
    references: [
      REF.mdnInnerHtml,
      REF.mdnDocumentWrite,
      REF.mdnInsertAdjacentHtml,
      REF.owaspXss,
      REF.owaspDomXss,
      REF.cwe79,
    ],
  },
  visit(node, ctx) {
    let problem: string | undefined;

    if (ts.isBinaryExpression(node)) {
      problem = assignmentProblem(node);
    } else if (ts.isCallExpression(node)) {
      problem = callProblem(node);
    }

    if (problem) {
      ctx.report(node, problem);
    }
  },
};

/** The `__html` value of a `dangerouslySetInnerHTML={{ __html: ... }}` attribute, when written inline. */
function innerHtmlValue(attribute: ts.JsxAttribute): ts.Expression | undefined {
  const init = attribute.initializer;

  if (!init || !ts.isJsxExpression(init) || !init.expression) {
    return undefined;
  }

  const object = skipParens(init.expression);

  if (!ts.isObjectLiteralExpression(object)) {
    return undefined;
  }

  for (const property of object.properties) {
    if (ts.isPropertyAssignment(property) && propertyNameText(property.name) === "__html") {
      return property.initializer;
    }
  }

  return undefined;
}

export const dangerousHtmlReview: Rule = {
  definition: {
    id: "typescript:dangerous-html-review",
    equivalents: { eslint: ["react/no-danger"] },
    name: "HTML injected with dangerouslySetInnerHTML should be reviewed",
    languages: LANGUAGES,
    type: "security-hotspot",
    severity: "major",
    tags: ["xss", "react", "cwe-79", "review"],
    enabledByDefault: true,
    effortMinutes: 10,
    description:
      "Reports the React `dangerouslySetInnerHTML` attribute when its `__html` value is not a constant string (a literal, or a `const` initialised with a literal).",
    rationale:
      "`dangerouslySetInnerHTML` bypasses React's escaping and inserts the value as HTML, which is an HTML sink in the sense of the OWASP XSS Prevention Cheat Sheet (CWE-79). Whether it is exploitable depends on where the HTML comes from, which static analysis cannot tell: HTML produced by a trusted renderer or a sanitizer is safe, user content is not. This is a security hotspot: it does not lower the security rating, but each occurrence should be reviewed.",
    exceptions:
      "Mark a reviewed occurrence with `// qualis-ignore-next-line typescript:dangerous-html-review -- reason`.",
    noncompliantExample:
      "const Comment = ({ body }: { body: string }) => <div dangerouslySetInnerHTML={{ __html: body }} />;",
    compliantExample: "const Comment = ({ body }: { body: string }) => <div>{body}</div>;",
    references: [REF.owaspXss, REF.cwe79],
  },
  visit(node, ctx) {
    if (!ts.isJsxAttribute(node) || node.name.getText(ctx.sf) !== "dangerouslySetInnerHTML") {
      return;
    }

    const value = innerHtmlValue(node);

    if (value && constantStringValue(value, ctx) !== undefined) {
      return;
    }

    ctx.report(node, "Review this dangerouslySetInnerHTML: make sure the HTML is trusted or sanitized.");
  },
};
