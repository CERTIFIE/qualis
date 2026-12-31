import { Languages } from "@qualis/i18n";
import { useEffect, useMemo, useState } from "react";
import { DocLinks } from "../../../lib/doc-links.ts";
import { DocsI18n } from "../../../lib/docs-i18n.ts";
import { DocsArticle } from "../../../components/DocsArticle/index.tsx";
import { AnchorLink, DocsHostContext } from "../../../lib/docs-context.tsx";
import { DocsSidebar } from "../../../components/DocsSidebar.tsx";
import { DocsToc } from "../../../components/DocsToc.tsx";
import { SITE_LOOKS } from "./lib/site-looks.ts";
import { SiteHeader } from "./components/SiteHeader.tsx";
import { SiteSearch } from "./components/SiteSearch.tsx";
import type { SitePageProps } from "../../types/site-page-props.ts";

/** Whether a key press opens (or closes) the search: ⌘K / Ctrl+K anywhere, / outside a field. */
function opensSearch(e: KeyboardEvent): boolean {
  const typing = /input|textarea|select/i.test(document.activeElement?.tagName ?? "");

  return ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing);
}

/** A page of the website: header, navigation, the page with its footer, "On this page" and the search dialog. */
export function SitePage({ page, nav, language, texts }: SitePageProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const host = useMemo(
    () => ({
      links: new DocLinks("site", page.slug, "", language),
      Link: AnchorLink,
      looks: SITE_LOOKS,
      i18n: new DocsI18n(Languages.byCode(language) ?? Languages.ENGLISH, texts),
    }),
    [page.slug, language, texts],
  );
  const { t } = host.i18n;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (opensSearch(e)) {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    };

    document.addEventListener("keydown", onKey);

    return () => document.removeEventListener("keydown", onKey);
  }, []);

  return (
    <DocsHostContext.Provider value={host}>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:p-2">
        {t("site.skip")}
      </a>
      <SiteHeader
        page={page}
        nav={nav}
        menuOpen={menuOpen}
        onMenu={() => setMenuOpen((o) => !o)}
        onSearch={() => setSearchOpen(true)}
      />
      <div className="mx-auto flex max-w-[1400px]">
        <div
          id="sidebar"
          className={`${menuOpen ? "" : "hidden "}w-full shrink-0 border-r border-line px-3 py-6 lg:sticky lg:top-14 lg:block lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:overflow-y-auto`}
        >
          <DocsSidebar nav={nav} current={page.slug} version={nav.versionLabel} />
        </div>
        <main id="content" className="min-w-0 flex-1 px-4 py-8 sm:px-8 lg:px-12">
          <div className={`mx-auto ${page.wide ? "max-w-5xl" : "max-w-3xl"}`}>
            <DocsArticle page={page} copyMarkdown />
            <footer className="mt-12 border-t border-line pt-6 text-[12.5px] text-faint">
              Qualis {nav.versionLabel} ·{" "}
              <a className="hover:text-fg" href={nav.releaseUrl}>
                {t("site.download")}
              </a>{" "}
              ·{" "}
              <a className="hover:text-fg" href={page.source ?? nav.repositoryUrl}>
                {t(page.source ? "site.source" : "site.sourceCode")}
              </a>{" "}
              · Apache-2.0 · {t("site.icons")}
            </footer>
          </div>
        </main>
        <aside className="hidden w-56 shrink-0 py-8 pr-6 xl:block">
          <div className="sticky top-22">{page.toc.length > 0 && <DocsToc toc={page.toc} />}</div>
        </aside>
      </div>
      {searchOpen && <SiteSearch onClose={() => setSearchOpen(false)} />}
    </DocsHostContext.Provider>
  );
}
