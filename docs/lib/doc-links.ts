import { Languages } from "@qualis/i18n";
import type { DocTarget } from "../types/doc-tree.ts";

/** How a host addresses the pages: the website by relative `.html` files, the UI by `/docs` paths. */
export type DocsHost = "site" | "app";

/** The links between pages of the documentation, as each host writes them. */
export class DocLinks {
  private readonly host: DocsHost;
  private readonly from: string;
  private readonly siteUrl: string;
  private readonly language: string;

  /**
   * Links written on the page `from` (its slug) of `host`; the UI links the files of the website at `siteUrl`. The
   * website has a folder for each `language` but English, whose pages are at its root.
   */
  constructor(host: DocsHost, from: string, siteUrl = "", language = Languages.ENGLISH.code) {
    this.host = host;
    this.from = from;
    this.siteUrl = siteUrl;
    this.language = language;
  }

  /** The address of a page, by its slug. */
  page(slug: string): string {
    if (this.host === "app") {
      return slug === "index" ? "/docs" : `/docs/${slug}`;
    }

    return `${"../".repeat(this.from.split("/").length - 1)}${slug}.html`;
  }

  /** The address of a page of the website in another language; null in the UI, whose addresses have no language. */
  inLanguage(language: string, slug: string): string | null {
    return this.host === "app" ? null : this.asset(`${DocLinks.folder(language)}${slug}.html`);
  }

  /** The folder of the pages of a language on the website. */
  static folder(language: string): string {
    return language === Languages.ENGLISH.code ? "" : `${language}/`;
  }

  /** The address of a link's target. */
  href(target: DocTarget): string {
    if ("url" in target) {
      return target.url;
    }

    if ("file" in target) {
      return this.host === "app" ? `${this.siteUrl}${target.file}` : this.asset(target.file);
    }

    const hash = target.hash === undefined ? "" : `#${target.hash}`;

    return "page" in target ? `${this.page(target.page)}${hash}` : hash;
  }

  /** The address of an asset of the website (`assets/app.js`), relative to the page. */
  asset(file: string): string {
    const page = `${DocLinks.folder(this.language)}${this.from}`;

    return `${"../".repeat(page.split("/").length - 1)}${file}`;
  }
}
