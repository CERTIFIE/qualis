import type { Node } from "web-tree-sitter";
import { Accessibility, MARKUP_RULES, type MarkupElement, type MarkupRuleId } from "@qualis/plugin-api";
import { ERB, type Rule, type RuleContext } from "../rule.js";
import { walk } from "../syntax.js";
import { callOf, literalText, option, positional } from "./expressions.js";

/** The name that a symbol or a text says. */
const nameIn = (node: Node | undefined): string | undefined =>
  node?.type === "simple_symbol" ? node.text.slice(1) : node && literalText(node);

const hasMore = (args: readonly Node[]) =>
  args.some((arg) => arg.type === "hash_splat_argument" || arg.type === "identifier");

/** `image_tag "chart.png"` without `alt:`. */
function isImageWithoutText(node: Node): boolean {
  const { receiver, name = "", args } = callOf(node);
  const isImage = receiver === null && /^(image_tag|image_submit_tag|vite_image_tag)$/.test(name);

  return isImage && !hasMore(args.slice(1)) && ["alt", "aria"].every((key) => option(args, key) === undefined);
}

/** `link_to "Save", "#"`, and `link_to "#" do`. */
function isLinkWithoutTarget(node: Node): boolean {
  const { receiver, name, args } = callOf(node);
  const target = positional(args)[node.childForFieldName("block") ? 0 : 1];

  return receiver === null && name === "link_to" && ["", "#"].includes((target && literalText(target)) ?? "-");
}

const FIELDS =
  /^((text|email|password|number|search|telephone|phone|url|date|time|datetime|month|week|color|file)_field|text_area|textarea|select|collection_select|check_box|checkbox)$/;

/** The names given to the helper `label` of a form: `:email` of `form.label :email`. */
function labelsOf(root: Node): Set<string> {
  const labels = new Set<string>();

  walk(root, (node) => {
    const { name, args } = node.type === "call" ? callOf(node) : { name: "", args: [] };
    const label = name === "label" || name === "label_tag" ? nameIn(args[0]) : undefined;

    if (label !== undefined) {
      labels.add(label);
    }
  });

  return labels;
}

const isLabelCall = (node: Node) => node.type === "call" && /^label(_tag)?$/.test(callOf(node).name ?? "");

/** Whether a helper is inside the block of a label: `form.label :email do`. */
function isInLabel(node: Node): boolean {
  for (let n = node.parent; n; n = n.parent) {
    if (isLabelCall(n)) {
      return true;
    }
  }

  return false;
}

/** `form.email_field :email` when no `form.label :email` is in the template. */
function isFieldWithoutLabel(node: Node, ctx: RuleContext): boolean {
  const { receiver, name = "", args } = callOf(node);
  const field = nameIn(args[0]);

  if (receiver === null || field === undefined || !FIELDS.test(name) || hasMore(args.slice(1)) || isInLabel(node)) {
    return false;
  }

  // A label written in HTML can be around the field or for its id, which Rails makes.
  const hasMarkupLabel = ctx.markup.some((e) => e.name === "label");
  const isNamed = ["aria", "aria-label", "title", "id"].some((key) => option(args, key) !== undefined);

  return !hasMarkupLabel && !isNamed && !labelsOf(node.tree.rootNode).has(field);
}

const HELPERS: Partial<Record<MarkupRuleId, [finds: (node: Node, ctx: RuleContext) => boolean, message: string]>> = {
  "image-without-text": [
    isImageWithoutText,
    'Say with alt: what this image shows, or write alt: "" when it is only a decoration.',
  ],
  "field-without-label": [isFieldWithoutLabel, "Give this field a label."],
  "link-without-target": [
    isLinkWithoutTarget,
    "This link leads nowhere; give it an address, or use a button for an action.",
  ],
};

/** Whether a helper of Rails makes the label of a field written in HTML: `label :user, :email` is for `user_email`. */
function hasHelperLabel({ attributes }: MarkupElement, root: Node): boolean {
  const id = attributes.get("id");

  return id !== undefined && [...labelsOf(root)].some((label) => id.endsWith(label));
}

const ruleFor = (id: MarkupRuleId): Rule => {
  const [finds, message] = HELPERS[id] ?? [];

  return {
    definition: { ...MARKUP_RULES[id], id: `ruby:${id}`, languages: [ERB] },
    visit(node, ctx) {
      if (node.type === "program") {
        for (const found of new Accessibility(ctx.markup).problems(id)) {
          if (id !== "field-without-label" || !hasHelperLabel(found.element, node)) {
            ctx.report(found.element.range, found.message);
          }
        }
      }

      if (finds && message && node.type === "call" && finds(node, ctx)) {
        ctx.report(node, message);
      }
    },
  };
};

/** The rules about the elements of a page, on the ERB templates. */
export const MARKUP: Rule[] = (Object.keys(MARKUP_RULES) as MarkupRuleId[]).map(ruleFor);
