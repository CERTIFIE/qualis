"use client";

import { useRouter } from "next/navigation";
import { useState, type KeyboardEvent } from "react";
import { SearchLooks } from "@/components/shared/lib/search-looks";
import { DocsSearchHits } from "@docs/components/DocsSearchHits.tsx";
import { DocsAppHost } from "@/components/DocsAppHost";
import { Search } from "@/lib/icons";
import { useDocsSuggestions } from "./lib/use-docs-suggestions";
import { usePlace } from "../lib/use-place";
import { useSearchShortcut } from "./lib/use-search-shortcut";
import { useI18n } from "#i18n";
import type { UiKey } from "@/lib/i18n/i18n";

/** The field while the header floats: a pill as the header, and a little lower. */
const FLOATING =
  "[transition:border-radius_var(--dur)_var(--ease-smooth),height_var(--dur)_var(--ease-smooth),background-color_0.2s] group-data-floating/header:h-8 group-data-floating/header:rounded-[999px] group-data-floating/header:bg-bg/60 motion-reduce:[transition:none]";

/** What the search looks for on this page. */
function labelOf(onDocs: boolean, slug: string | null): UiKey {
  if (onDocs) {
    return "search.docs";
  }

  return slug ? "search.files" : "search.projects";
}

/** The page that lists what was searched: the files of the project, or the projects. */
function resultsUrl(slug: string | null, query: string): string {
  const q = encodeURIComponent(query);

  return slug ? `/p/${encodeURIComponent(slug)}/code?view=files&q=${q}` : `/?q=${q}`;
}

/** The page of a result of the documentation. */
function docsUrl(slug: string): string {
  return slug === "index" ? "/docs" : `/docs/${slug}`;
}

/** Where the arrows lead among the suggestions. */
const STEPS: ReadonlyMap<string, 1 | -1> = new Map([
  ["ArrowDown", 1],
  ["ArrowUp", -1],
]);

/**
 * Header search: files of the current project, projects on the home page, the documentation (pages and rules, with
 * suggestions while typing) on /docs pages. ⌘K / Ctrl+K and / focus it.
 */
export function HeaderSearch() {
  const { t } = useI18n();
  const router = useRouter();
  const { pathname, slug, onDocs } = usePlace();
  const field = useSearchShortcut();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [searchedOn, setSearchedOn] = useState(pathname);

  // A new page closes the search and clears it (adjusted while rendering, not in an effect).
  if (searchedOn !== pathname) {
    setSearchedOn(pathname);
    setOpen(false);
    setQuery("");
  }

  const { hits, active, ...suggestions } = useDocsSuggestions(query, onDocs);
  const showsHits = open && hits.length > 0;
  const label = t(labelOf(onDocs, slug));
  const submit = () => {
    const hit = hits[active];

    if (!onDocs) {
      router.push(resultsUrl(slug, query.trim()));
    } else if (hit) {
      setOpen(false);
      router.push(docsUrl(hit.slug));
    }
  };
  const onFocus = () => {
    setOpen(true);
    suggestions.load();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = STEPS.get(e.key);

    if (!hits.length) {
      return;
    }

    if (e.key === "Escape") {
      setOpen(false);
    } else if (step) {
      e.preventDefault();
      suggestions.move(step);
    }
  };
  const combobox = onDocs && { role: "combobox", "aria-expanded": showsHits, "aria-controls": "docs-hits" };

  // `search` is the landmark; `contents` keeps the form's own box where the layout expects it.
  return (
    <search className="contents">
      <form
        className={`${SearchLooks.BOX} max-w-[260px]`}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <Search className={SearchLooks.ICON} aria-hidden strokeWidth={1.75} />
        <input
          ref={field}
          className={`${SearchLooks.INPUT} ${FLOATING}`}
          type="search"
          placeholder={label}
          aria-label={label}
          autoComplete="off"
          value={query}
          {...combobox}
          onFocus={onFocus}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onChange={(e) => {
            setQuery(e.target.value);
            suggestions.restart();
            setOpen(true);
          }}
          onKeyDown={onKeyDown}
        />
        <kbd className="absolute top-1/2 right-[9px] transform-[translateY(-50%)] text-[11px] text-faint">⌘K</kbd>
        {showsHits && (
          <DocsAppHost siteUrl="">
            <DocsSearchHits id="docs-hits" hits={hits} active={active} />
          </DocsAppHost>
        )}
      </form>
    </search>
  );
}
