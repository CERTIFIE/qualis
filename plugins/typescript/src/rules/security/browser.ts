// What a page does with its links, its frames and its messages, and the windows of Electron.
import ts from "typescript";
import { WebAddress } from "@qualis/plugin-api";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { isAssignment, propertyNameText, simpleName, stringValue } from "../expressions.js";
import { containsNode, methodCall } from "../values.js";
import { bare } from "./request.js";

/** The function that receives the messages of other windows. */
function messageHandler(node: ts.Node): ts.Expression | undefined {
  if (isAssignment(node)) {
    const isWindow =
      ts.isPropertyAccessExpression(node.left) && /^(window|self)$/.test(simpleName(node.left.expression) ?? "");

    return isWindow && simpleName(node.left) === "onmessage" ? node.right : undefined;
  }

  const isCall = ts.isCallExpression(node) && simpleName(node.expression) === "addEventListener";
  const owner = isCall ? (methodCall(node)?.object ?? undefined) : undefined;
  const isWindow = isCall && (!owner || /^(window|self|globalThis)$/.test(simpleName(owner) ?? ""));

  return isWindow && stringValue(node.arguments[0]) === "message" ? node.arguments[1] : undefined;
}

const isFunction = (node: ts.Expression) => ts.isArrowFunction(node) || ts.isFunctionExpression(node);

export const uncheckedMessage: Rule = {
  definition: define("unchecked-message", {
    name: "Messages between windows should name their origin",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 15,
    description: 'Reports `postMessage(data, "*")`, and handlers of `message` that do not read `origin`.',
    rationale:
      'With `"*"` any page that holds the window receives the data. Without a check of `origin`, any page can send a message and be obeyed (CWE-346).',
    noncompliantExample: "frame.contentWindow.postMessage(data, '*');",
    compliantExample: "frame.contentWindow.postMessage(data, 'https://shop.example.com');",
    references: [REF.mdnPostMessage, REF.cwe346],
  }),
  visit(node, ctx) {
    const call = methodCall(node);

    if (call?.name === "postMessage" && stringValue(call.args[1]) === "*") {
      ctx.report(node, "Any page can receive this message; write the origin of the one that should.");
    }

    const handler = messageHandler(node);
    const checks = (n: ts.Node) => ts.isIdentifier(n) && (n.text === "origin" || n.text === "source");

    if (handler && isFunction(handler) && !containsNode(handler, checks)) {
      ctx.report(handler, "Any page can send this message; check event.origin first.");
    }
  },
};

const ESCAPED = new Set(["<", ">", "&", '"', "'", "\\", "`", "\n", "/"]);

export const incompleteEscape: Rule = {
  definition: define("incomplete-escape", {
    name: "An escape should replace every occurrence",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 10,
    description: 'Reports `replace()` with a text such as `"<"` or `"\'"`, which changes only the first one.',
    rationale:
      "`replace()` with a text stops at the first occurrence, so the second `<` of a value goes through (CWE-116). Use `replaceAll()`, or better the escape of a library.",
    noncompliantExample: "const safe = name.replace('<', '&lt;');",
    compliantExample: "const safe = name.replaceAll('<', '&lt;');",
    references: [REF.mdnReplaceAll, REF.cwe116],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const [searched, replacement] = call?.name === "replace" ? call.args : [];
    const text = stringValue(searched) ?? "";
    const written = stringValue(replacement);

    // Two times the same character, an entity or a backslash before it.
    if (
      ESCAPED.has(text) &&
      written !== undefined &&
      (/^(&[#\w]+;|\\+.?)$/s.test(written) || written === text + text)
    ) {
      ctx.report(node, `This escapes only the first ${JSON.stringify(text)}; use replaceAll().`);
    }
  },
};

const ADDRESS_NAME = /(url|uri|href|host|hostname|origin|domain|referr?er)$/i;

/** Whether a check of a site accepts others: `includes("a.com")` takes `a.com.evil.io`. */
function isLooseCheck(name: string, text: string): boolean {
  switch (name) {
    case "includes":
    case "indexOf":
      return WebAddress.isDomain(text);
    case "endsWith":
      return !/^[./@]/.test(text) && !text.includes("://") && WebAddress.isDomain(text);
    case "startsWith":
      return text.includes("://") && WebAddress.isDomain(text);
    default:
      return false;
  }
}

export const looseDomainCheck: Rule = {
  definition: define("loose-domain-check", {
    name: "The site of an address should be compared whole",
    type: "vulnerability",
    severity: "major",
    effortMinutes: 15,
    description: "Reports addresses checked with `includes()`, `startsWith()` or `endsWith()` on the name of a site.",
    rationale:
      "`https://example.com.evil.io` and `https://evil.io/?example.com` pass the check too (CWE-20). Read the address with `new URL()` and compare its `hostname` or `origin`.",
    noncompliantExample: "const isOurs = url.includes('example.com');",
    compliantExample: "const isOurs = new URL(url).hostname === 'example.com';",
    references: [REF.mdnUrlHostname, REF.cwe20],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const text = stringValue(call?.args[0]);

    if (!call || text === undefined || !ADDRESS_NAME.test(simpleName(bare(call.object)) ?? "")) {
      return;
    }

    if (isLooseCheck(call.name, text)) {
      ctx.report(node, "Other sites pass this check too; compare the hostname of new URL().");
    }
  },
};

export const scriptUrl: Rule = {
  definition: {
    ...define("script-url", {
      name: "Addresses should not hold code",
      type: "vulnerability",
      severity: "minor",
      effortMinutes: 10,
      description: "Reports texts that start with `javascript:`.",
      rationale:
        "It is a hidden `eval()`, which a content security policy has to allow for the whole page (CWE-95). Use a button and a handler of the click.",
      noncompliantExample: "link.href = 'javascript:open()';",
      compliantExample: "link.addEventListener('click', open);",
      references: [REF.mdnJavascriptUrl, REF.cwe95],
    }),
    equivalents: { eslint: ["no-script-url"] },
  },
  visit(node, ctx) {
    const isValue =
      ts.isPropertyAssignment(node.parent ?? node) ||
      ts.isJsxAttribute(node.parent ?? node) ||
      isAssignment(node.parent ?? node);

    if (isValue && ts.isStringLiteralLike(node) && /^\s*javascript:\s*\S/i.test(node.text)) {
      ctx.report(node, "Use a handler of the click instead of an address with code.");
    }
  },
};

const attributeNames = ({ attributes }: ts.JsxOpeningLikeElement, ctx: RuleContext) =>
  attributes.properties.map((p) => (ts.isJsxAttribute(p) ? p.name.getText(ctx.sf) : "..."));

export const openFrame: Rule = {
  definition: define("open-frame", {
    name: "A frame with another site should have the sandbox attribute",
    type: "security-hotspot",
    severity: "minor",
    effortMinutes: 10,
    description: "Reports `<iframe>` elements with an external address and without `sandbox`.",
    rationale:
      "Without `sandbox` the page inside can move the visitor to another address, open windows and start downloads (CWE-1021). `sandbox` allows only what you list.",
    noncompliantExample: 'const map = <iframe title="Map" src="https://maps.example.com" />;',
    compliantExample: 'const map = <iframe title="Map" src="https://maps.example.com" sandbox="allow-scripts" />;',
    references: [REF.mdnIframeSandbox, REF.cwe1021],
  }),
  visit(node, ctx) {
    const isElement = ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node);

    if (!isElement || node.tagName.getText(ctx.sf) !== "iframe") {
      return;
    }

    const names = attributeNames(node, ctx);
    const source = node.attributes.properties.find((p) => ts.isJsxAttribute(p) && p.name.getText(ctx.sf) === "src");

    if (
      source &&
      /=\s*\{?["'`]https?:/.test(source.getText(ctx.sf)) &&
      !names.includes("sandbox") &&
      !names.includes("...")
    ) {
      ctx.report(node, "Add sandbox with only what this page needs to do.");
    }
  },
};

/** The options of a window of Electron that give the page the powers of Node.js, with the value that does it. */
const WINDOW_OPTIONS: Readonly<Record<string, ts.SyntaxKind>> = {
  nodeIntegration: ts.SyntaxKind.TrueKeyword,
  nodeIntegrationInWorker: ts.SyntaxKind.TrueKeyword,
  contextIsolation: ts.SyntaxKind.FalseKeyword,
  webSecurity: ts.SyntaxKind.FalseKeyword,
  allowRunningInsecureContent: ts.SyntaxKind.TrueKeyword,
};

export const openElectronWindow: Rule = {
  definition: define("open-electron-window", {
    name: "The pages of an Electron window should not reach Node.js",
    type: "vulnerability",
    severity: "critical",
    effortMinutes: 60,
    description:
      "Reports `webPreferences` with `nodeIntegration: true`, `contextIsolation: false`, `webSecurity: false` or similar.",
    rationale:
      "One script injected in the page can then read the files and run programs on the computer of the user (CWE-1188). Keep the defaults and expose only the functions the page needs with a preload script.",
    noncompliantExample: "const main = new BrowserWindow({ webPreferences: { nodeIntegration: true } });",
    compliantExample: "const main = new BrowserWindow({ webPreferences: { preload } });",
    references: [REF.electronSecurity, REF.cwe1188],
  }),
  visit(node, ctx) {
    const name = ts.isPropertyAssignment(node) ? propertyNameText(node.name) : undefined;
    const holder = node.parent?.parent;
    const isWindow = holder && ts.isPropertyAssignment(holder) && propertyNameText(holder.name) === "webPreferences";

    if (name && isWindow && ts.isPropertyAssignment(node) && node.initializer.kind === WINDOW_OPTIONS[name]) {
      ctx.report(node, `${name} gives the page the powers of the program; remove it.`);
    }
  },
};
