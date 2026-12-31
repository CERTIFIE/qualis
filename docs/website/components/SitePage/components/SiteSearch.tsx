import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useDocsHost } from "../../../../lib/docs-context.tsx";
import type { DocsSearchEntry } from "../../../../types/docs-data.ts";
import { DocsSearch } from "../../../../lib/docs-search.ts";
import { DocsSearchHits } from "../../../../components/DocsSearchHits.tsx";

/** The search index of the website, loaded by assets/search-index.js so that it also works from file:// pages. */
function searchIndex(): DocsSearchEntry[] {
  const index: unknown = Reflect.get(window, "QUALIS_SEARCH");

  return Array.isArray(index) ? index.filter((e): e is DocsSearchEntry => typeof e === "object" && e !== null) : [];
}

/**
 * The search dialog of the website: pages and rules. It is mounted when it opens, so every search starts empty;
 * Escape and a click outside its box close it.
 */
export function SiteSearch({ onClose }: { onClose: () => void }) {
  const {
    links,
    i18n: { t },
  } = useDocsHost();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useMemo(() => new DocsSearch(searchIndex()), []);
  const hits = search.find(query);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      id="search"
      aria-label={t("site.search")}
      className="fixed inset-0 z-50 m-0 h-full max-h-none w-full max-w-none items-start justify-center bg-black/50 px-4 pt-[12vh] open:flex backdrop:bg-transparent"
      onClose={onClose}
    >
      <div className="relative z-10 w-full max-w-xl border border-line-strong bg-bg">
        <div className="flex items-center gap-2 border-b border-line px-4">
          <Search className="icon text-faint" aria-hidden />
          <input
            className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-faint"
            placeholder={t("site.searchPages")}
            aria-label={t("site.searchPages")}
            autoComplete="off"
            spellCheck={false}
            value={query}
            aria-controls="search-results"
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(hits.length, 1));
              } else if (e.key === "Enter" && hits[active]) {
                window.location.href = links.page(hits[active].slug);
              }
            }}
          />
          <span className="label text-faint">Esc</span>
        </div>
        <div className="max-h-[60vh] overflow-y-auto py-1">
          {hits.length > 0 ? (
            <DocsSearchHits id="search-results" hits={hits} active={active} />
          ) : (
            <p className="px-4 py-6 text-center text-[13px] text-faint">{t("site.noResults", { query })}</p>
          )}
        </div>
      </div>
      {/* The page behind the box: a click on it closes the search, as Escape does. It comes after the box, so that
          the dialog gives the focus to the search field. */}
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label={t("site.closeSearch")}
        tabIndex={-1}
        onClick={() => dialog.current?.close()}
      />
    </dialog>
  );
}
