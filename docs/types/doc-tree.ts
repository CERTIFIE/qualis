// The documentation as data: the Markdown of a page becomes this tree, which both hosts (the website and the UI)
// render with the same components. It holds no HTML: every piece of text is text.

/** Where a link leads: a page of the documentation (by slug, with an optional section), a section of the same page,
 * a file the website publishes (a JSON Schema), or an address outside the documentation. */
export type DocTarget = { page: string; hash?: string } | { hash: string } | { file: string } | { url: string };

export type DocInline =
  | { type: "text"; text: string }
  | { type: "strong" | "em" | "del"; children: DocInline[] }
  | { type: "code"; text: string }
  | { type: "link"; target: DocTarget; children: DocInline[] }
  | { type: "br" };

/** One panel of a code block: a block with several panels shows them as tabs. */
export interface DocCodePanel {
  label: string;
  code: string;
}

export type DocCalloutKind = "note" | "tip" | "warning";

/** The colour a badge takes: a rule's type (danger, warning, accent), its id (strong), or none. */
export type DocBadgeTone = "strong" | "danger" | "warning" | "accent" | "plain";

/** A rule of the catalog of every rule, with what its filters search. */
export interface DocCatalogRule {
  id: string;
  name: string;
  page: string;
  plugin: string;
  type: string;
  typeLabel: string;
  severity: string;
  search: string;
}

export interface DocCatalogOption {
  value: string;
  label: string;
}

export type DocBlock =
  | { type: "heading"; depth: number; id: string; children: DocInline[] }
  | { type: "paragraph"; children: DocInline[] }
  | {
      type: "list";
      ordered: boolean;
      start: number;
      loose: boolean;
      items: DocBlock[][];
      /** For a task list (`- [ ]`), whether each item is checked; null for an item that is not a task. */
      checks: Array<boolean | null>;
    }
  | { type: "code"; title: string; panels: DocCodePanel[] }
  | { type: "table"; header: DocInline[][]; rows: DocInline[][][] }
  | { type: "callout"; kind: DocCalloutKind; children: DocBlock[] }
  | { type: "quote"; children: DocBlock[] }
  | { type: "rule" }
  | { type: "features"; items: Array<{ title: string; text: string }> }
  | { type: "badges"; items: Array<{ text: string; tone: DocBadgeTone }> }
  | {
      type: "catalog";
      rules: DocCatalogRule[];
      plugins: DocCatalogOption[];
      types: DocCatalogOption[];
      severities: DocCatalogOption[];
    };
