import { Menu, Moon, Search, Sun } from "lucide-react";
import { QualisLogo } from "../../../../components/QualisLogo.tsx";
import { LanguageSelect } from "../../../../components/LanguageSelect/index.tsx";
import { useDocsHost } from "../../../../lib/docs-context.tsx";
import { ChosenLanguage } from "../../../../lib/chosen-language.ts";
import type { DocsNav, DocsPage } from "../../../../types/docs-data.ts";

/** Switches between the dark and the light theme; the choice is remembered by the browser. */
function toggleTheme(): void {
  const dark = document.documentElement.classList.toggle("dark");

  try {
    localStorage.setItem("qualis-theme", dark ? "dark" : "light");
  } catch {
    // Storage can be unavailable (private mode, file:// pages): the choice holds for this page only.
  }
}

/** The header of the website: logo, main links, download, source code, search, language and theme. */
export function SiteHeader({
  page,
  nav,
  menuOpen,
  onMenu,
  onSearch,
}: {
  page: DocsPage;
  nav: DocsNav;
  menuOpen: boolean;
  onMenu: () => void;
  onSearch: () => void;
}) {
  const {
    links,
    i18n: { t, language },
  } = useDocsHost();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4 lg:px-6">
        <button
          type="button"
          className="text-muted lg:hidden"
          aria-controls="sidebar"
          aria-expanded={menuOpen}
          aria-label={t("site.menu")}
          onClick={onMenu}
        >
          <Menu className="size-5" aria-hidden />
        </button>
        <a href={links.page("index")} className="flex items-center gap-2" aria-label={t("site.home")}>
          <QualisLogo className="size-6 text-accent" />
          <span className="font-mono text-[14px] font-medium tracking-[0.12em] uppercase">Qualis</span>
        </a>
        <nav className="hidden items-center gap-5 md:flex" aria-label={t("site.main")}>
          {nav.top.map((entry) => {
            const active = entry.slug === page.slug || entry.groups.includes(page.group);

            return (
              <a
                key={entry.slug}
                href={links.page(entry.slug)}
                className={`label py-1 ${active ? "border-b border-fg text-fg" : "text-faint hover:text-fg"}`}
              >
                {entry.title}
              </a>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <a href={nav.releaseUrl} className="label hidden text-faint hover:text-fg sm:inline">
            {t("site.download")}
          </a>
          <a href={nav.repositoryUrl} className="label hidden text-faint hover:text-fg sm:inline">
            GitHub
          </a>
          <button
            type="button"
            className="flex w-9 items-center gap-2 border border-line px-2.5 py-1.5 text-[13px] text-faint hover:border-line-strong sm:w-56"
            aria-label={t("site.search")}
            onClick={onSearch}
          >
            <Search className="icon" aria-hidden />
            <span className="hidden sm:inline">{t("site.search")}</span>
            <span className="label ml-auto hidden sm:inline">⌘K</span>
          </button>
          <LanguageSelect
            label={t("site.language")}
            current={language.code}
            className="flex p-1.5 text-muted hover:text-fg [&>svg]:size-[18px]"
            onChoose={(code) => {
              ChosenLanguage.write(code);
              window.location.href = links.inLanguage(code, page.slug) ?? "";
            }}
          />
          <button
            type="button"
            className="p-1.5 text-muted hover:text-fg"
            aria-label={t("site.theme")}
            onClick={toggleTheme}
          >
            <span className="hidden dark:inline">
              <Sun className="size-[18px]" aria-hidden />
            </span>
            <span className="dark:hidden">
              <Moon className="size-[18px]" aria-hidden />
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
