import type { DocsNav, DocsPage } from "../../types/docs-data.ts";
import type { DocsTexts } from "../../types/docs-texts.ts";

/** What a page of the website is rendered from, on the server and again in the browser. */
export interface SitePageProps {
  page: DocsPage;
  nav: DocsNav;
  /** The code of its language, with the texts of the components. */
  language: string;
  texts: DocsTexts;
}
