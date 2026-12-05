// Security rules about HTML sinks (XSS) and debugger statements.
import ts from "typescript";
import { REF } from "../references.js";
import { constantStringValue, isConstantString, LANGUAGES, propertyNameText, skipParens, type Rule } from "./context.js";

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
    references: [REF.mdnInnerHtml, REF.mdnDocumentWrite, REF.mdnInsertAdjacentHtml, REF.owaspXss, REF.owaspDomXss, REF.cwe79],
  },
  visit(node, ctx) {
    if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.EqualsToken || node.operatorToken.kind === ts.SyntaxKind.PlusEqualsToken)) {
      const left = node.left;

      if (ts.isPropertyAccessExpression(left) && (left.name.text === "innerHTML" || left.name.text === "outerHTML") && !isConstantString(node.right)) {
        ctx.report(node, `Do not assign variable data to ${left.name.text}; use textContent or sanitize the HTML.`);
      }

      return;
    }

    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const name = node.expression.name.text;
      const object = node.expression.expression;

      if ((name === "write" || name === "writeln") && ts.isIdentifier(object) && object.text === "document") {
        if (node.arguments.some((a) => !isConstantString(a))) {
          ctx.report(node, `Do not pass variable data to document.${name}().`);
        }
      } else if (name === "insertAdjacentHTML" && node.arguments.length >= 2 && !isConstantString(node.arguments[1]!)) {
        ctx.report(node, "Do not pass variable data to insertAdjacentHTML(); use insertAdjacentText() or sanitize the HTML.");
      }

      return;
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
    exceptions: "Mark a reviewed occurrence with `// qualis-ignore-next-line typescript:dangerous-html-review -- reason`.",
    noncompliantExample: "const Comment = ({ body }: { body: string }) => <div dangerouslySetInnerHTML={{ __html: body }} />;",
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

export const noDebugger: Rule = {
  definition: {
    id: "typescript:no-debugger",
    name: "debugger statements should be removed",
    languages: LANGUAGES,
    type: "vulnerability",
    severity: "minor",
    tags: ["debug", "cwe-489"],
    enabledByDefault: true,
    effortMinutes: 5,
    description: "Reports `debugger` statements.",
    rationale:
      "A `debugger` statement invokes any available debugging functionality, pausing execution where a debugger is attached (MDN). Debug code left in a released product is classified by MITRE as active debug code (CWE-489).",
    noncompliantExample: "function total(items) {\n  debugger;\n  return items.reduce(sum, 0);\n}",
    compliantExample: "function total(items) {\n  return items.reduce(sum, 0);\n}",
    references: [REF.mdnDebugger, REF.cwe489],
  },
  visit(node, ctx) {
    if (node.kind === ts.SyntaxKind.DebuggerStatement) {
      ctx.report(node, "Remove this debugger statement.");
    }
  },
};
