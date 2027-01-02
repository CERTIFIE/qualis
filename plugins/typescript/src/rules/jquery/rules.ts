// The mistakes and the old habits of code written with jQuery.
import ts from "typescript";
import { REF } from "../../references.js";
import type { Rule, RuleContext } from "../context.js";
import { define } from "../define.js";
import { isConcatenation, isConstantString, propertyNameText, stringValue } from "../expressions.js";
import { hasSpread, isFalse, objectOf, optionOf } from "../security/options.js";
import { bare, isFromRequest } from "../security/request.js";
import { containsNode, methodCall } from "../values.js";
import { isJquery, isSelection, selection, utilityCall } from "./objects.js";

/** The methods that read a text as HTML; `html()` does nothing else. */
const WRITERS = new Set(
  "append prepend after before replaceWith wrap wrapAll wrapInner appendTo prependTo insertBefore insertAfter".split(
    " ",
  ),
);

/** Whether an expression builds markup with something that is not constant: `"<li>" + name + "</li>"`. */
function buildsMarkup(node: ts.Expression): boolean {
  const e = bare(node);

  return (
    (isConcatenation(e) || ts.isTemplateExpression(e)) &&
    !isConstantString(e) &&
    /["'`]\s*<[a-z!/]|>["'`]/i.test(e.getText())
  );
}

/** The HTML with variable data that a call writes in the page. */
function writtenHtml(node: ts.Node, ctx: RuleContext): ts.Expression | undefined {
  const call = methodCall(node);
  const made = selection(node, ctx)?.arguments[0];

  if (made) {
    return buildsMarkup(made) || isFromRequest(made, ctx) ? made : undefined;
  }

  if (!call || !isSelection(call.object, ctx)) {
    return undefined;
  }

  if (call.name === "html") {
    const [html] = call.args;
    const isFunction = html && (ts.isArrowFunction(html) || ts.isFunctionExpression(html));

    return html && !isFunction && !isConstantString(html) && !isSelection(html, ctx) ? html : undefined;
  }

  return WRITERS.has(call.name) ? call.args.find((arg) => buildsMarkup(arg) || isFromRequest(arg, ctx)) : undefined;
}

const TAGS = ["jquery"];

const jqueryHtml: Rule = {
  definition: define("jquery-html-injection", {
    name: "Variable data should not become HTML through jQuery",
    type: "vulnerability",
    severity: "major",
    tags: [...TAGS, "xss"],
    effortMinutes: 20,
    description:
      "Reports `.html()` with a value that is not constant, and `$()`, `.append()`, `.before()` and the similar methods with HTML built from variables or with a part of the address.",
    rationale:
      "jQuery reads these texts as HTML and runs the scripts inside them: a name that holds a tag becomes code of the page (CWE-79). Write the data with `.text()`, `.val()` or `.attr()`, which never read it as HTML.",
    noncompliantExample: "$('#name').html(user.name);",
    compliantExample: "$('#name').text(user.name);",
    references: [REF.jqueryHtml, REF.owaspDomXss, REF.cwe79],
  }),
  visit(node, ctx) {
    const html = writtenHtml(node, ctx);

    if (html) {
      ctx.report(html, "This data becomes HTML of the page; write it with text(), or clean it first.");
    }
  },
};

/** The functions and the methods that are gone, with the version and what takes their place. */
const REMOVED_UTILITIES: Readonly<Record<string, [version: string, instead: string]>> = {
  browser: ["1.9", "a check of the feature you need"],
  sub: ["1.9", "a plugin"],
  isArray: ["4.0", "Array.isArray()"],
  isFunction: ["4.0", "typeof"],
  isNumeric: ["4.0", "Number.isFinite()"],
  isWindow: ["4.0", "a comparison with window"],
  nodeName: ["4.0", "the nodeName property"],
  now: ["4.0", "Date.now()"],
  parseJSON: ["4.0", "JSON.parse()"],
  trim: ["4.0", "the trim() of strings"],
  type: ["4.0", "typeof"],
  unique: ["4.0", "jQuery.uniqueSort()"],
};
const REMOVED_METHODS: Readonly<Record<string, [version: string, instead: string]>> = {
  live: ["1.9", ".on()"],
  die: ["1.9", ".off()"],
  size: ["3.0", ".length"],
  andSelf: ["3.0", ".addBack()"],
  unload: ["3.0", '.on("unload", …)'],
};
/** What `$.ajax()` answers no longer has these methods. */
const REMOVED_ANSWERS: Readonly<Record<string, [version: string, instead: string]>> = {
  success: ["3.0", ".done()"],
  error: ["3.0", ".fail()"],
  complete: ["3.0", ".always()"],
};
const REQUESTS = /^(ajax|get|post|getJSON|getScript)$/;

const entry = (table: Readonly<Record<string, [string, string]>>, name: string) =>
  Object.hasOwn(table, name) ? table[name] : undefined;

/** The version that removed what a node uses, and what to use instead. */
function removed(node: ts.Node, ctx: RuleContext): [name: string, version: string, instead: string] | undefined {
  if (ts.isPropertyAccessExpression(node) && isJquery(node.expression, ctx)) {
    const found = entry(REMOVED_UTILITIES, node.name.text);

    return found && [`jQuery.${node.name.text}`, ...found];
  }

  const call = methodCall(node);

  if (!call) {
    return undefined;
  }

  const isAnswer = REQUESTS.test(utilityCall(bare(call.object), ctx)?.name ?? "");
  // `.load(fn)` is the event; `.load("/a.html")` is still there.
  const isEvent = /^(load|error)$/.test(call.name) && call.args[0] !== undefined && ts.isFunctionLike(call.args[0]);
  const event: [string, string] | undefined = isEvent ? ["3.0", `.on("${call.name}", …)`] : undefined;
  const method = isSelection(call.object, ctx) ? (entry(REMOVED_METHODS, call.name) ?? event) : undefined;
  const found = isAnswer ? entry(REMOVED_ANSWERS, call.name) : method;

  return found && [`.${call.name}()`, ...found];
}

const jqueryRemoved: Rule = {
  definition: define("jquery-removed-api", {
    name: "Functions that jQuery has removed should not be used",
    type: "bug",
    severity: "major",
    tags: TAGS,
    effortMinutes: 10,
    description:
      "Reports what versions 1.9, 3.0 and 4.0 of jQuery removed, such as `.live()`, `.size()`, `.andSelf()`, `$.ajax().success()`, `$.trim()` and `$.parseJSON()`.",
    rationale:
      "With an updated jQuery the call fails and the code after it does not run. The old versions that still have them no longer receive corrections, and have known vulnerabilities.",
    noncompliantExample: "$('.remove').live('click', remove);",
    compliantExample: "$(document).on('click', '.remove', remove);",
    references: [REF.jqueryUpgrade19, REF.jqueryUpgrade3, REF.jqueryUpgrade4],
  }),
  visit(node, ctx) {
    const found = removed(node, ctx);

    if (found) {
      const [name, version, instead] = found;

      ctx.report(node, `jQuery ${version} removed ${name}; use ${instead}.`);
    }
  },
};

const DEPRECATED: Readonly<Record<string, string>> = { bind: "on", unbind: "off", delegate: "on", undelegate: "off" };

const jqueryDeprecated: Rule = {
  definition: define("jquery-deprecated-event", {
    name: "Events should be attached with .on() and .off()",
    type: "code-smell",
    severity: "minor",
    tags: TAGS,
    effortMinutes: 5,
    description: "Reports `.bind()`, `.unbind()`, `.delegate()` and `.undelegate()`.",
    rationale:
      "jQuery has declared them deprecated since version 3.0: they only call `.on()` and `.off()`, and can disappear.",
    noncompliantExample: "$('#save').bind('click', save);",
    compliantExample: "$('#save').on('click', save);",
    references: [REF.jqueryUpgrade3],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const instead = call && Object.hasOwn(DEPRECATED, call.name) ? DEPRECATED[call.name] : undefined;

    if (call && instead !== undefined && isSelection(call.object, ctx)) {
      ctx.report(node, `Use .${instead}() in place of .${call.name}().`);
    }
  },
};

/** What the language does by itself. */
const NATIVE: Readonly<Record<string, string>> = {
  each: "forEach()",
  map: "the map() of arrays",
  grep: "filter()",
  inArray: "includes() or indexOf()",
  extend: "Object.assign() or the spread",
  proxy: "bind() or an arrow function",
  makeArray: "Array.from()",
  merge: "concat()",
};

const jqueryNative: Rule = {
  definition: define("jquery-native-equivalent", {
    name: "What the language does should not need jQuery",
    type: "code-smell",
    severity: "info",
    tags: TAGS,
    enabledByDefault: false,
    effortMinutes: 5,
    description:
      "Reports the functions of jQuery on arrays and objects that JavaScript has by itself, such as `$.each()`, `$.inArray()` and `$.extend()`.",
    rationale:
      "The methods of the language are known to everyone, are faster and have types. It matters for who wants to leave jQuery little by little, and for this reason the rule is off by default.",
    exceptions: "`$.extend(true, …)`, which copies also the objects inside, is ignored.",
    noncompliantExample: "$.each(orders, (i, order) => print(order));",
    compliantExample: "orders.forEach((order) => print(order));",
    references: [REF.jqueryUpgrade4],
  }),
  visit(node, ctx) {
    const call = utilityCall(node, ctx);
    const native = call && Object.hasOwn(NATIVE, call.name) ? NATIVE[call.name] : undefined;
    const isDeep = call?.args[0]?.kind === ts.SyntaxKind.TrueKeyword;

    if (call && native !== undefined && !isDeep) {
      ctx.report(node, `JavaScript does this by itself: use ${native}.`);
    }
  },
};

/** The settings of `$.ajax({ … })` and of `$.ajax(url, { … })`. */
const settingsOf = (args: readonly ts.Expression[], ctx: RuleContext) =>
  args.map((arg) => objectOf(arg, ctx)).find((object) => object !== undefined);

const jquerySync: Rule = {
  definition: define("jquery-sync-request", {
    name: "A request should not stop the page",
    type: "bug",
    severity: "major",
    tags: TAGS,
    effortMinutes: 30,
    description: "Reports `$.ajax()` and `$.ajaxSetup()` with `async: false`.",
    rationale:
      "Until the answer arrives the browser does nothing else: the page does not scroll and the buttons do not react. With a slow network it looks broken. Use the answer in `.done()` or after `await`.",
    noncompliantExample: "$.ajax({ url: '/orders', async: false });",
    compliantExample: "$.ajax({ url: '/orders' }).done(show).fail(warn);",
    references: [REF.jqueryAjax],
  }),
  visit(node, ctx) {
    const call = utilityCall(node, ctx);
    const settings = call && /^ajax(Setup)?$/.test(call.name) ? settingsOf(call.args, ctx) : undefined;

    if (isFalse(optionOf(settings, "async"))) {
      ctx.report(node, "The page stays still until the answer arrives; wait for it with done() or await.");
    }
  },
};

/** Whether an address leads to this site, as far as the code says. */
const isOwn = (address: ts.Expression | undefined) => {
  const text = address && ts.isTemplateExpression(address) ? address.head.text : stringValue(address);

  return text !== undefined && /^(\/(?!\/)|\.{1,2}\/|[\w-]+[/.](?!.*:\/\/))/.test(text);
};

/** Whether a request runs the code that another site answers. */
function runsRemoteCode(node: ts.Node, ctx: RuleContext): boolean {
  const call = utilityCall(node, ctx);

  if (!call || !REQUESTS.test(call.name)) {
    return false;
  }

  const settings = settingsOf(call.args, ctx);
  const [first] = call.args;
  const url = optionOf(settings, "url") ?? (first && !objectOf(first, ctx) ? bare(first) : undefined);
  const type = stringValue(optionOf(settings, "dataType")) ?? stringValue(call.args.at(-1));
  const isJsonp = type === "jsonp" || /[?&]\w+=\?(&|$)/.test(stringValue(url) ?? "");

  return (isJsonp || call.name === "getScript" || type === "script") && !isOwn(url);
}

const jqueryRemoteCode: Rule = {
  definition: define("jquery-remote-code", {
    name: "Running code that another site answers should be reviewed",
    type: "security-hotspot",
    severity: "major",
    tags: TAGS,
    effortMinutes: 30,
    description:
      "Reports JSONP requests, `$.getScript()` and `dataType: 'script'`, unless the address is a path of this site.",
    rationale:
      "The answer is not data but a script, which runs in the page with the session of the visitor: whoever controls that site, or that address, controls yours (CWE-829). Ask for JSON, with CORS when it comes from another site.",
    noncompliantExample: "$.ajax({ url: 'https://partner.example/prices', dataType: 'jsonp' });",
    compliantExample: "$.ajax({ url: 'https://partner.example/prices', dataType: 'json' }).done(show).fail(warn);",
    references: [REF.jqueryAjax, REF.cwe829],
  }),
  visit(node, ctx) {
    if (runsRemoteCode(node, ctx)) {
      ctx.report(node, "This runs the code that the other site answers; ask for JSON, or check who controls it.");
    }
  },
};

const FAILURE = /^(fail|catch|always)$/;

/** Whether the methods called on a request say what to do when it fails. */
function handlesFailure(request: ts.CallExpression): boolean {
  let e: ts.Node = request;

  while (ts.isPropertyAccessExpression(e.parent) && ts.isCallExpression(e.parent.parent)) {
    const call = e.parent.parent;

    if (FAILURE.test(e.parent.name.text) || (e.parent.name.text === "then" && call.arguments.length > 1)) {
      return true;
    }

    e = call;
  }

  // What is kept, returned or awaited is handled elsewhere.
  return !ts.isExpressionStatement(e.parent);
}

const jqueryUnhandled: Rule = {
  definition: define("jquery-unhandled-request", {
    name: "A request should say what happens when it fails",
    type: "code-smell",
    severity: "minor",
    tags: TAGS,
    effortMinutes: 10,
    description:
      "Reports `$.ajax()`, `$.get()`, `$.post()` and `$.getJSON()` without `error`, `.fail()` or `.catch()`, when the result is not used.",
    rationale:
      "When the network or the server fails nothing happens: the user waits for something that does not come, and there is no trace of the error.",
    exceptions: "Files that set a handler for every request, with `ajaxError()` or `ajaxSetup()`, are ignored.",
    noncompliantExample: "$.post('/orders', order).done(show);",
    compliantExample: "$.post('/orders', order).done(show).fail(warn);",
    references: [REF.jqueryAjax],
  }),
  visit(node, ctx) {
    const call = utilityCall(node, ctx);

    if (!call || !ts.isCallExpression(node) || !/^(ajax|get|post|getJSON)$/.test(call.name)) {
      return;
    }

    const settings = call.name === "ajax" ? settingsOf(call.args, ctx) : undefined;
    const isUnknown = call.name === "ajax" && (!settings || hasSpread(settings));
    const hasHandler = settings?.properties.some(
      (p) => p.name && /^(error|complete)$/.test(propertyNameText(p.name) ?? ""),
    );

    if (!isUnknown && !hasHandler && !handlesFailure(node) && !/ajaxError|ajaxSetup/.test(ctx.sf.text)) {
      ctx.report(node, "When this request fails nobody knows; add fail().");
    }
  },
};

const STATES = /^(checked|disabled|selected|readonly|multiple|required|open)$/i;

const jqueryState: Rule = {
  definition: define("jquery-attribute-state", {
    name: "The state of a field should be read and written with .prop()",
    type: "bug",
    severity: "minor",
    tags: TAGS,
    effortMinutes: 2,
    description:
      "Reports `.attr()` and `.removeAttr()` used for `checked`, `disabled`, `selected` and the other attributes that are only on or off.",
    rationale:
      "The attribute is what the HTML said when the page was loaded; the property is what the field is now. After a click `.attr('checked')` still gives the old value, and setting it may not change the box.",
    noncompliantExample: "const isOn = $('#news').attr('checked');",
    compliantExample: "const isOn = $('#news').prop('checked');",
    references: [REF.jqueryProp, REF.jqueryUpgrade19],
  }),
  visit(node, ctx) {
    const call = methodCall(node);
    const isAttribute = call?.name === "attr" || call?.name === "removeAttr";

    if (call && isAttribute && STATES.test(stringValue(call.args[0]) ?? "") && isSelection(call.object, ctx)) {
      ctx.report(node, "Use prop(), which gives and sets the state the field has now.");
    }
  },
};

/** How many times the same search is made before it is worth a variable. */
const MAX_SEARCHES = 3;

const jqueryRepeated: Rule = {
  definition: define("jquery-repeated-search", {
    name: "The same elements should not be searched again and again",
    type: "code-smell",
    severity: "minor",
    tags: TAGS,
    effortMinutes: 5,
    description: `Reports a function that calls \`$()\` with the same selector more than ${MAX_SEARCHES} times.`,
    rationale:
      "Each call searches the whole page again, and a change of the selector must be made everywhere. Keep the result in a variable.",
    noncompliantExample:
      "function reset() { $('#name').val(''); $('#name').removeClass('wrong'); $('#name').show(); $('#name').focus(); }",
    compliantExample:
      "function reset() { const $name = $('#name'); $name.val(''); $name.removeClass('wrong'); $name.show(); $name.focus(); }",
    references: [REF.jquerySelectors],
  }),
  visit(node, ctx) {
    if (!ts.isFunctionLike(node)) {
      return;
    }

    const searches = new Map<string, ts.CallExpression[]>();

    ts.forEachChild(node, (child) => {
      containsNode(child, (inside) => {
        const found = selection(inside, ctx);
        const selector = found?.arguments.length === 1 ? stringValue(found.arguments[0]) : undefined;

        if (found && selector !== undefined && !selector.includes("<") && ownerOf(found) === node) {
          searches.set(selector, [...(searches.get(selector) ?? []), found]);
        }

        return false;
      });
    });

    for (const [selector, [first, ...others]] of searches) {
      if (first && others.length >= MAX_SEARCHES) {
        ctx.report(
          first,
          `This function searches “${selector}” ${others.length + 1} times; keep the result in a variable.`,
        );
      }
    }
  },
};

/** The function a node is written in. */
const ownerOf = (node: ts.Node) => ts.findAncestor(node.parent, ts.isFunctionLike);

/** The rules about jQuery. */
export const JQUERY: Rule[] = [
  jqueryHtml,
  jqueryRemoteCode,
  jqueryRemoved,
  jquerySync,
  jqueryState,
  jqueryDeprecated,
  jqueryUnhandled,
  jqueryRepeated,
  jqueryNative,
];
