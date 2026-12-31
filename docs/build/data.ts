// The data step: every page of the documentation as a tree (docs/types/doc-tree.ts), with the navigation and the search
// index. Both hosts render this data with the same components.
import { readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import path from "node:path";
import type { DocsNav, DocsPage, DocsSearchEntry } from "../types/docs-data.ts";
import { MarkdownTree, type MarkdownPage } from "../lib/markdown-tree.ts";
import { Edition } from "./edition.ts";
import { Navigation } from "./navigation.ts";
import { PLACEHOLDERS } from "./placeholders.ts";
import { pluginFolder, ruleUrl } from "./plugins.ts";
import { RuleMarkdown } from "./rule-markdown.ts";
import { CHANNEL, CONTENT, DOCS, RELEASE_URL, REPO_URL, SITE_URL, VERSION, sourceUrl, treeUrl } from "./settings.ts";

/** The languages of the code blocks of included files, by extension. */
const INCLUDE_LANGUAGES: Readonly<Record<string, string>> = { ".ts": "ts", ".py": "python", ".json": "json" };

/**
 * `{{include:examples/…}}`: a file of docs/examples as a code block titled with its path, so that what a page
 * shows is the code the tests run.
 */
function included(page: string, file: string): string {
  const absolute = path.resolve(DOCS, file);

  if (!absolute.startsWith(path.join(DOCS, "examples") + path.sep)) {
    throw new Error(`${page}: {{include:${file}}} must name a file of docs/examples`);
  }

  const language = INCLUDE_LANGUAGES[path.extname(file)] ?? "text";
  const code = readFileSync(absolute, "utf8").trimEnd();
  const title = file.slice("examples/".length);

  return "```" + `${language} title="${title}"\n${code}\n` + "```";
}

/** The body of a content page with its {{placeholders}} and {{include:…}} files replaced. */
function withPlaceholders(file: string, body: string, edition: Edition): string {
  const withFiles = body.replaceAll(/\{\{include:([a-z0-9/._-]+)\}\}/g, (_, name: string) => included(file, name));

  return withFiles.replaceAll(/\{\{([a-z-]+)\}\}/g, (_, name: string) => {
    const value = PLACEHOLDERS[name];

    if (!value) {
      throw new Error(`${file}: unknown placeholder {{${name}}}`);
    }

    return value(edition);
  });
}

/** The pages of an edition, and what the search finds in them. */
class EditionPages {
  readonly pages: DocsPage[] = [];
  readonly search: DocsSearchEntry[] = [];
  readonly navigation: Navigation;
  private readonly edition: Edition;
  private readonly markdown: RuleMarkdown;
  private readonly english = new RuleMarkdown(Edition.ENGLISH);

  constructor(edition: Edition) {
    this.edition = edition;
    this.navigation = new Navigation(edition);
    this.markdown = new RuleMarkdown(edition);
  }

  async guides(): Promise<void> {
    for (const file of (await readdir(CONTENT)).filter((f) => f.endsWith(".md")).sort()) {
      const slug = file.replace(/\.md$/, "");
      const { guide, english, translation } = this.edition.guide(file);
      const { title, description } = guide;

      if (!title) {
        throw new Error(`${file}: the page has no title`);
      }

      const isTranslated = guide !== english;
      const markdown = withPlaceholders(file, guide.body, this.edition);
      const { blocks, toc } = isTranslated
        ? this.translated(slug, markdown, withPlaceholders(file, english.body, Edition.ENGLISH))
        : MarkdownTree.parse(markdown, slug);
      const folder = isTranslated ? `docs/content/${this.edition.language.code}` : "docs/content";

      this.add(slug, {
        title,
        description,
        blocks,
        toc,
        markdown: `# ${title}\n\n${markdown}`,
        source: sourceUrl(`${folder}/${file}`),
        ...(translation === "current" ? {} : { translation }),
      });

      this.search.push({
        kind: "page",
        section: this.navigation.groupOf(slug),
        title,
        slug,
        text: `${description} ${toc.map((entry) => entry.text).join(" · ")}`,
      });
    }
  }

  rules(): void {
    const { t, rules } = this.edition;

    for (const rule of rules) {
      const slug = ruleUrl(rule).replace(/\.html$/, "");
      const original = Edition.ENGLISH.rules.find(({ id }) => id === rule.id) ?? rule;
      const markdown = this.markdown.page(rule);
      const { blocks, toc } = this.translated(slug, markdown, this.english.page(original));

      this.search.push({
        kind: "rule",
        section: t("list.rule"),
        title: rule.name,
        slug,
        text: `${rule.id} ${rule.tags.join(" ")} ${rule.description}`,
      });

      this.add(slug, {
        title: rule.name,
        description: t("rule.description", { type: t(`type.${rule.type}`), name: rule.plugin.name }),
        blocks: [{ type: "badges", items: this.markdown.badges(rule) }, ...blocks],
        toc,
        markdown: `# ${rule.name}\n\n${markdown}`,
        source: treeUrl(pluginFolder(rule.plugin)),
      });
    }
  }

  ruleLists(): void {
    const { t, plugins, rules } = this.edition;

    for (const plugin of plugins) {
      const slug = `rules/${plugin.id}`;
      const title = t("list.title", { name: plugin.name });
      const markdown = this.markdown.list(plugin);

      this.search.push({ kind: "page", section: t("group.rules"), title, slug, text: plugin.description ?? "" });

      this.add(slug, {
        title,
        description: t("list.description", { name: plugin.name }),
        ...this.translated(slug, markdown, this.english.list(plugin)),
        markdown,
      });
    }

    const title = t("page.rules/index");

    this.search.push({
      kind: "page",
      section: t("group.rules"),
      title,
      slug: "rules/index",
      text: t("search.rules"),
    });

    this.add("rules/index", {
      title,
      description: t("catalog.description", { count: rules.length }),
      blocks: [this.markdown.catalog()],
      wide: true,
    });
  }

  /** The tree of a page, with the anchors of its English headings: a link to a section is the same in every language. */
  private translated(slug: string, markdown: string, english: string): MarkdownPage {
    return this.edition.isEnglish
      ? MarkdownTree.parse(markdown, slug)
      : MarkdownTree.parse(markdown, slug, MarkdownTree.anchors(english));
  }

  /** Adds a page with its group and its neighbours in the navigation order. */
  private add(slug: string, fields: Pick<DocsPage, "title" | "blocks"> & Partial<DocsPage>): void {
    this.pages.push({
      slug,
      group: this.navigation.groupOf(slug),
      description: "",
      toc: [],
      wide: false,
      markdown: "",
      source: null,
      ...fields,
      ...this.navigation.around(slug),
    });
  }
}

/** The version as the pages show it: with the channel of a beta or development build. */
function versionLabel({ t }: Edition): string {
  if (CHANNEL === "beta") {
    return t("version.beta", { version: VERSION });
  }

  return CHANNEL === "dev" ? t("version.development", { version: VERSION }) : VERSION;
}

/** Every page, the navigation and the search index of the documentation in a language. */
export async function buildData(
  edition: Edition = Edition.ENGLISH,
): Promise<{ pages: DocsPage[]; nav: DocsNav; search: DocsSearchEntry[] }> {
  const content = new EditionPages(edition);

  await content.guides();
  content.rules();
  content.ruleLists();

  const nav = {
    version: VERSION,
    versionLabel: versionLabel(edition),
    groups: content.navigation.groups,
    top: content.navigation.top,
    repositoryUrl: REPO_URL,
    siteUrl: SITE_URL,
    releaseUrl: RELEASE_URL,
    stableUrl: CHANNEL === "beta" ? SITE_URL : null,
  };

  return { pages: content.pages, nav, search: content.search };
}
