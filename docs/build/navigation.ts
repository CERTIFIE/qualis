// The navigation of the documentation: the sidebar groups, the header links and the order of the pages.
import type { DocsNav, DocsNavGroup, DocsPageLink } from "../types/docs-data.ts";
import type { Edition, PagesKey } from "./edition.ts";

type GroupName = "getStarted" | "guides" | "concepts" | "rules" | "reference";

/** The groups, with the slugs of their pages; the rules of every plugin follow the ones of the rules group. */
const GROUPS: ReadonlyArray<{ name: GroupName; icon: string; slugs: readonly string[] }> = [
  {
    name: "getStarted",
    icon: "rocket",
    slugs: [
      "index",
      "installation",
      "usage",
      "add-plugins",
      "ui-install",
      "web-ui",
      "plugins",
      "plugin-tutorial",
      "process-plugin-tutorial",
      "language-plugins",
      "contributing",
    ],
  },
  {
    name: "guides",
    icon: "terminal-2",
    slugs: ["configuration", "several-projects", "ci", "compliance-evidence", "security", "cli"],
  },
  {
    name: "concepts",
    icon: "chart-dots",
    slugs: [
      "metrics",
      "ratings",
      "quality-gate",
      "new-code",
      "coverage-and-tests",
      "external-issues",
      "dependencies",
      "environment-variables",
      "sensitive-data",
      "duplications",
    ],
  },
  { name: "rules", icon: "list-check", slugs: ["rules/index"] },
  { name: "reference", icon: "book-2", slugs: ["report-format", "sources"] },
];

/** The links of the header of the website, with the groups that make each one current. */
const TOP: ReadonlyArray<{
  slug: string;
  name: "docs" | "rules" | "report" | "plugins";
  groups: readonly GroupName[];
}> = [
  { slug: "index", name: "docs", groups: ["getStarted", "guides", "concepts"] },
  { slug: "rules/index", name: "rules", groups: ["rules"] },
  { slug: "report-format", name: "report", groups: [] },
  { slug: "plugins", name: "plugins", groups: [] },
];

/** The navigation in the language of an edition. */
export class Navigation {
  readonly groups: DocsNavGroup[];
  readonly top: DocsNav["top"];
  /** Every page in order: the previous and next links follow it. */
  private readonly order: DocsPageLink[];
  private readonly edition: Edition;

  constructor(edition: Edition) {
    this.edition = edition;

    this.groups = GROUPS.map(({ name, icon, slugs }) => ({
      title: edition.t(`group.${name}`),
      icon,
      items: [
        ...slugs.map((slug) => ({ slug, title: edition.t(`page.${slug}` as PagesKey) })),
        ...(name === "rules" ? edition.plugins.map((p) => ({ slug: `rules/${p.id}`, title: p.name })) : []),
      ],
    }));

    this.top = TOP.map(({ slug, name, groups }) => ({
      slug,
      title: edition.t(`top.${name}`),
      groups: groups.map((group) => edition.t(`group.${group}`)),
    }));

    this.order = this.groups.flatMap((group) => group.items);
  }

  /** The title of the group of a page. */
  groupOf(slug: string): string {
    if (slug.startsWith("rules/")) {
      return this.edition.t("group.rules");
    }

    const group = this.groups.find(({ items }) => items.some((item) => item.slug === slug));

    return group?.title ?? this.edition.t("group.docs");
  }

  /** The pages before and after one. */
  around(slug: string): { prev: DocsPageLink | null; next: DocsPageLink | null } {
    const position = this.order.findIndex((o) => o.slug === slug);

    return {
      prev: this.order[position - 1] ?? null,
      next: position === -1 ? null : (this.order[position + 1] ?? null),
    };
  }
}
