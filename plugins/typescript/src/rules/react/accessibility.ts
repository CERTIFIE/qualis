import ts from "typescript";
import { Accessibility, MARKUP_RULES, type MarkupElement, type MarkupRuleId } from "@qualis/plugin-api";
import { LANGUAGES, type Rule, type RuleContext } from "../context.js";
import { simpleName, stringValue } from "../expressions.js";
import { attributeOf, hasSpread, returnedBy, valueOf, type JsxOpening } from "./jsx.js";

/** The examples of the rules, written in JSX. */
const EXAMPLES: Readonly<Record<MarkupRuleId, [noncompliant: string, compliant: string]>> = {
  "image-without-text": [
    'const chart = <img src="chart.png" />;',
    'const chart = <img src="chart.png" alt="Sales of 2026, by month" />;',
  ],
  "field-without-label": [
    'const field = <input type="email" name="email" />;',
    'const field = <label>Email <input type="email" name="email" /></label>;',
  ],
  "click-without-keyboard": [
    "const save = <div onClick={submit}>Save</div>;",
    'const save = <button type="button" onClick={submit}>Save</button>;',
  ],
  "unknown-aria": [
    'const close = <button aria-labeledby="title">…</button>;',
    'const close = <button aria-labelledby="title">…</button>;',
  ],
  "link-without-target": [
    'const save = <a href="#" onClick={submit}>Save</a>;',
    'const orders = <a href="/orders">Orders</a>;',
  ],
  "opener-link": [
    'const link = <a href="https://partner.example" target="_blank" rel="opener">Partner</a>;',
    'const link = <a href="https://partner.example" target="_blank" rel="noopener">Partner</a>;',
  ],
};

/** The rules of ESLint that look for the same. */
const EQUIVALENTS: Readonly<Record<MarkupRuleId, string[]>> = {
  "image-without-text": ["jsx-a11y/alt-text"],
  "field-without-label": ["jsx-a11y/label-has-associated-control", "jsx-a11y/control-has-associated-label"],
  "click-without-keyboard": ["jsx-a11y/click-events-have-key-events"],
  "unknown-aria": ["jsx-a11y/aria-props", "jsx-a11y/aria-role"],
  "link-without-target": ["jsx-a11y/anchor-is-valid"],
  "opener-link": ["react/jsx-no-target-blank"],
};

/** The value of an attribute: a text, `true`, or undefined when it is known only when the page is made. */
function textOf(attribute: ts.JsxAttribute, name: string): string | undefined {
  const value = valueOf(attribute);

  if (!value) {
    // `aria-hidden` alone is true, as `disabled`; a text such as `alt` alone is empty.
    return name.startsWith("aria-") ? "true" : "";
  }

  if (value.kind === ts.SyntaxKind.TrueKeyword || value.kind === ts.SyntaxKind.FalseKeyword) {
    return value.kind === ts.SyntaxKind.TrueKeyword ? "true" : "false";
  }

  return stringValue(value);
}

/** `onClick={(event) => event.stopPropagation()}`: the element only keeps the click for itself. */
function onlyStops(attribute: ts.JsxAttribute): boolean {
  const value = valueOf(attribute);
  const isHandler = value !== undefined && (ts.isArrowFunction(value) || ts.isFunctionExpression(value));

  if (!isHandler) {
    return false;
  }

  const [only, ...others] = ts.isBlock(value.body)
    ? value.body.statements.map((s) => (ts.isExpressionStatement(s) ? s.expression : undefined))
    : returnedBy(value);

  return (
    others.length === 0 &&
    only !== undefined &&
    ts.isCallExpression(only) &&
    simpleName(only.expression) === "stopPropagation"
  );
}

/** Whether an element is in a `<label>`, or in a component that gives its content one: `<Field label="Name">`. */
const isLabelled = (opening: JsxOpening) =>
  ts.findAncestor(
    opening.parent,
    (n) =>
      ts.isJsxElement(n) &&
      n.openingElement !== opening &&
      (/label$|^[A-Z].*(field|control|slot)/i.test(n.openingElement.tagName.getText()) ||
        (/^[A-Z]/.test(n.openingElement.tagName.getText()) && attributeOf(n.openingElement, "label") !== undefined)),
  ) !== undefined;

const RENAMED: Readonly<Record<string, string>> = { htmlfor: "for" };

function elementOf(opening: JsxOpening, { sf, lines }: RuleContext): MarkupElement {
  const attributes = new Map<string, string | undefined>();

  for (const attribute of opening.attributes.properties.filter(ts.isJsxAttribute)) {
    const written = attribute.name.getText(sf).toLowerCase();
    const name = RENAMED[written] ?? written;

    if (name !== "onclick" || !onlyStops(attribute)) {
      attributes.set(name, textOf(attribute, name));
    }
  }

  return {
    name: opening.tagName.getText(sf),
    attributes,
    hasMore: hasSpread(opening),
    isLabelled: isLabelled(opening),
    range: lines.range(opening.getStart(sf), opening.end),
  };
}

/** The elements of each file: every rule reads the same ones. */
const READ = new WeakMap<ts.SourceFile, Accessibility>();

function accessibilityOf(ctx: RuleContext): Accessibility {
  const known = READ.get(ctx.sf);

  if (known) {
    return known;
  }

  const elements: MarkupElement[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      elements.push(elementOf(node, ctx));
    }

    ts.forEachChild(node, visit);
  };

  visit(ctx.sf);
  const accessibility = new Accessibility(elements);

  READ.set(ctx.sf, accessibility);

  return accessibility;
}

const ruleFor = (id: MarkupRuleId): Rule => {
  const [noncompliantExample, compliantExample] = EXAMPLES[id];

  return {
    definition: {
      ...MARKUP_RULES[id],
      id: `typescript:${id}`,
      languages: LANGUAGES,
      equivalents: { eslint: EQUIVALENTS[id] },
      noncompliantExample,
      compliantExample,
    },
    check(ctx) {
      for (const { element, message } of accessibilityOf(ctx).problems(id)) {
        // `javascript:` has a rule of its own, for every place where an address can be.
        if (id !== "link-without-target" || !element.attributes.get("href")?.startsWith("javascript:")) {
          ctx.report(element.range, message);
        }
      }
    },
  };
};

/** The rules about the elements of a page, on JSX. */
export const MARKUP: Rule[] = (Object.keys(MARKUP_RULES) as MarkupRuleId[]).map(ruleFor);
