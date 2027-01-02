import type { Reference, RuleDefinition } from "@qualis/schema";
import type { MarkupElement } from "./markup.js";

const w3c = (title: string, url: string): Reference => ({ publisher: "W3C", title, url });
const wcag = (title: string, page: string): Reference =>
  w3c(title, `https://www.w3.org/WAI/WCAG22/Understanding/${page}.html`);

/** What a plugin adds to a rule about the elements of a page: its id, its languages and, when needed, its examples. */
type MarkupRule = Omit<RuleDefinition, "id" | "languages">;

const SHARED: Pick<RuleDefinition, "type" | "tags" | "enabledByDefault"> = {
  type: "bug",
  tags: ["accessibility"],
  enabledByDefault: true,
};

/** The rules about the elements of a page, the same for every language that writes HTML. */
export const MARKUP_RULES = {
  "image-without-text": {
    ...SHARED,
    name: "Images should have a text alternative",
    severity: "major",
    effortMinutes: 5,
    description: "Reports images without the `alt` attribute, and image buttons without a name.",
    rationale:
      "Who cannot see the image hears its file name, or nothing at all. `alt` says what the image shows; when it is only a decoration, an empty `alt` tells the screen reader to skip it.",
    noncompliantExample: '<img src="chart.png">',
    compliantExample: '<img src="chart.png" alt="Sales of 2026, by month">',
    references: [wcag("Understanding SC 1.1.1: Non-text Content", "non-text-content")],
  },
  "field-without-label": {
    ...SHARED,
    name: "Form fields should have a label",
    severity: "major",
    effortMinutes: 5,
    description:
      "Reports `input`, `select` and `textarea` that are not inside a `<label>`, have no label for their `id` in the file, and no `aria-label`, `aria-labelledby` or `title`.",
    rationale:
      "Without a label a screen reader does not say what to write, and a click on the text does not reach the field. A placeholder is not a label: it disappears with the first letter.",
    noncompliantExample: 'Email <input type="email" name="email">',
    compliantExample: '<label for="email">Email</label> <input type="email" name="email" id="email">',
    references: [wcag("Understanding SC 3.3.2: Labels or Instructions", "labels-or-instructions")],
  },
  "click-without-keyboard": {
    ...SHARED,
    name: "What can be clicked should also work with the keyboard",
    severity: "major",
    effortMinutes: 10,
    description:
      "Reports elements such as `div` and `span` that react to a click and not to the keyboard. Use a `<button>`.",
    rationale:
      "Who uses a keyboard or a screen reader cannot reach the element, or cannot press it. A `<button>` does both by itself.",
    noncompliantExample: '<div onclick="save()">Save</div>',
    compliantExample: '<button type="button" onclick="save()">Save</button>',
    references: [wcag("Understanding SC 2.1.1: Keyboard", "keyboard")],
  },
  "unknown-aria": {
    ...SHARED,
    name: "ARIA roles and attributes should exist",
    severity: "major",
    effortMinutes: 5,
    description: "Reports `aria-*` attributes and values of `role` that the WAI-ARIA standard does not define.",
    rationale:
      "Browsers ignore a role or an attribute they do not know, usually written with a mistake, and who uses a screen reader does not get the information.",
    noncompliantExample: '<button aria-labeledby="title">…</button>',
    compliantExample: '<button aria-labelledby="title">…</button>',
    references: [
      w3c("Accessible Rich Internet Applications (WAI-ARIA) 1.2", "https://www.w3.org/TR/wai-aria-1.2/"),
      wcag("Understanding SC 4.1.2: Name, Role, Value", "name-role-value"),
    ],
  },
  "link-without-target": {
    ...SHARED,
    name: "A link should lead somewhere",
    severity: "minor",
    effortMinutes: 10,
    description:
      "Reports links whose address is empty, `#` or `javascript:`, and links without an address that react to a click. Use a `<button>` for an action.",
    rationale:
      "A screen reader announces a link, and the keyboard, the middle button and “open in a new tab” promise a page that does not exist.",
    noncompliantExample: '<a href="#" onclick="save()">Save</a>',
    compliantExample: '<a href="/orders">Orders</a>',
    references: [wcag("Understanding SC 4.1.2: Name, Role, Value", "name-role-value")],
  },
  "opener-link": {
    ...SHARED,
    name: "A page opened in a new tab should not control the one that opened it",
    type: "vulnerability",
    severity: "minor",
    tags: ["cwe-1022"],
    effortMinutes: 5,
    description: 'Reports links with `target="_blank"` and `rel="opener"`.',
    rationale:
      "With `opener` the new page can replace yours with one that imitates it (CWE-1022). Browsers protect these links by themselves: it is enough not to ask for the contrary.",
    noncompliantExample: '<a href="https://partner.example" target="_blank" rel="opener">Partner</a>',
    compliantExample: '<a href="https://partner.example" target="_blank" rel="noopener">Partner</a>',
    references: [
      {
        publisher: "MDN Web Docs",
        title: "rel=noopener",
        url: "https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/noopener",
      },
      {
        publisher: "MITRE CWE",
        id: "CWE-1022",
        title: "Use of Web Link to Untrusted Target with window.opener Access",
        url: "https://cwe.mitre.org/data/definitions/1022.html",
      },
    ],
  },
} satisfies Record<string, MarkupRule>;

export type MarkupRuleId = keyof typeof MARKUP_RULES;

const words = (text: string) => new Set(text.split(" "));

/** The roles of WAI-ARIA 1.2, with those of the modules for graphics and for digital publishing by their prefix. */
const ROLES = words(
  "alert alertdialog application article banner blockquote button caption cell checkbox code columnheader combobox " +
    "complementary contentinfo definition deletion dialog directory document emphasis feed figure form generic grid " +
    "gridcell group heading img image insertion link list listbox listitem log main mark marquee math menu menubar " +
    "menuitem menuitemcheckbox menuitemradio meter navigation none note option paragraph presentation progressbar " +
    "radio radiogroup region row rowgroup rowheader scrollbar search searchbox separator slider spinbutton status " +
    "strong subscript suggestion superscript switch tab table tablist tabpanel term textbox time timer toolbar " +
    "tooltip tree treegrid treeitem comment",
);

/** The attributes of WAI-ARIA 1.2 and the ones browsers already know of 1.3. */
const ARIA = words(
  "activedescendant atomic autocomplete braillelabel brailleroledescription busy checked colcount colindex " +
    "colindextext colspan controls current describedby description details disabled dropeffect errormessage expanded " +
    "flowto grabbed haspopup hidden invalid keyshortcuts label labelledby level live modal multiline " +
    "multiselectable orientation owns placeholder posinset pressed readonly relevant required roledescription " +
    "rowcount rowindex rowindextext rowspan selected setsize sort valuemax valuemin valuenow valuetext",
);

const INTERACTIVE = words(
  "a button input select textarea option optgroup label summary details video audio iframe embed object area menuitem " +
    "html body form dialog",
);
const NAMELESS_INPUTS = words("hidden submit reset button image");
const KEYS = ["onkeydown", "onkeyup", "onkeypress"];

/** Finds the problems of the elements of a page. */
export class Accessibility {
  private readonly labelled: ReadonlySet<string>;
  /** Whether a label is for a field known only when the page is made: it can be for any. */
  private readonly hasOpenLabel: boolean;

  constructor(private readonly elements: readonly MarkupElement[]) {
    // ASP.NET writes the `for` of a label from its `asp-for`, and the `id` of a field from the same attribute.
    const targets = elements
      .filter(({ name, attributes }) => /label$/i.test(name) && (attributes.has("for") || attributes.has("asp-for")))
      .map(({ attributes }) => attributes.get("for") ?? attributes.get("asp-for"));

    this.labelled = new Set(targets.flatMap((target) => target ?? []));
    this.hasOpenLabel = targets.includes(undefined);
  }

  /** The elements a rule reports, with what to say of each. */
  problems(rule: MarkupRuleId): { element: MarkupElement; message: string }[] {
    return this.elements
      .filter(({ name }) => /^[a-z][a-z0-9]*$/.test(name))
      .flatMap((element) => {
        const message = this.problemOf(rule, element);

        return message === undefined ? [] : [{ element, message }];
      });
  }

  private problemOf(rule: MarkupRuleId, element: MarkupElement): string | undefined {
    switch (rule) {
      case "image-without-text":
        return Accessibility.isImageWithoutText(element)
          ? 'Say with alt what this image shows, or write alt="" when it is only a decoration.'
          : undefined;
      case "field-without-label":
        return this.isFieldWithoutLabel(element) ? "Give this field a label." : undefined;
      case "click-without-keyboard":
        return Accessibility.isClickOnly(element)
          ? "The keyboard cannot reach or press this element; use a button."
          : undefined;
      case "unknown-aria":
        return Accessibility.unknownAria(element);
      case "link-without-target":
        return Accessibility.isLinkWithoutTarget(element)
          ? "This link leads nowhere; give it an address, or use a button for an action."
          : undefined;
      case "opener-link":
        return Accessibility.givesOpener(element)
          ? 'The new page can replace this one; remove "opener" from rel.'
          : undefined;
    }
  }

  /** Whether an element has one of some attributes with a value, or could have it from somewhere else. */
  private static has(element: MarkupElement, ...names: string[]): boolean {
    return element.hasMore || names.some((name) => element.attributes.has(name) && element.attributes.get(name) !== "");
  }

  private static isHidden({ attributes }: MarkupElement): boolean {
    const role = attributes.get("role");

    return attributes.get("aria-hidden") === "true" || role === "presentation" || role === "none";
  }

  private static isImageWithoutText(element: MarkupElement): boolean {
    const { name, attributes } = element;
    const isButton = name === "input" && attributes.get("type") === "image";

    if ((name !== "img" && !isButton) || Accessibility.isHidden(element)) {
      return false;
    }

    return !Accessibility.has(element, "aria-label", "aria-labelledby", "title") && !attributes.has("alt");
  }

  private isFieldWithoutLabel(element: MarkupElement): boolean {
    const { name, attributes } = element;
    const isField = ["input", "select", "textarea"].includes(name);
    const isNameless = attributes.has("type") && NAMELESS_INPUTS.has(attributes.get("type")?.toLowerCase() ?? "hidden");

    if (!isField || isNameless || element.isLabelled || Accessibility.isHidden(element)) {
      return false;
    }

    const id = attributes.get("id") ?? attributes.get("asp-for");
    const hasOpenId = attributes.has("id") && attributes.get("id") === undefined;
    const hasLabel = id !== undefined && (this.labelled.has(id) || this.hasOpenLabel);

    return !hasLabel && !hasOpenId && !Accessibility.has(element, "aria-label", "aria-labelledby", "title");
  }

  private static isClickOnly(element: MarkupElement): boolean {
    const { name, attributes } = element;

    return (
      attributes.has("onclick") &&
      !INTERACTIVE.has(name) &&
      !Accessibility.isHidden(element) &&
      !Accessibility.has(element, ...KEYS) &&
      !attributes.has("contenteditable")
    );
  }

  private static unknownAria({ attributes }: MarkupElement): string | undefined {
    const unknown = [...attributes.keys()].find((name) => name.startsWith("aria-") && !ARIA.has(name.slice(5)));
    const roles = (attributes.get("role") ?? "").split(/\s+/).filter(Boolean);
    const role = roles.find((r) => !ROLES.has(r.toLowerCase()) && !/^(doc|graphics)-/.test(r));

    if (unknown !== undefined) {
      return `"${unknown}" is not an attribute of WAI-ARIA.`;
    }

    return role === undefined ? undefined : `"${role}" is not a role of WAI-ARIA.`;
  }

  private static isLinkWithoutTarget(element: MarkupElement): boolean {
    const { name, attributes } = element;

    if (name !== "a" || element.hasMore) {
      return false;
    }

    if (!attributes.has("href")) {
      return attributes.has("onclick") && ![...attributes.keys()].some((key) => /^(asp-|to$)/.test(key));
    }

    const href = attributes.get("href")?.trim();

    return href !== undefined && (href === "" || href === "#" || href.startsWith("javascript:"));
  }

  private static givesOpener({ name, attributes }: MarkupElement): boolean {
    const rel = (attributes.get("rel") ?? "").toLowerCase().split(/\s+/);

    return name === "a" && attributes.get("target") === "_blank" && rel.includes("opener");
  }
}
