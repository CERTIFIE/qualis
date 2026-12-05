"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Search } from "@/components/icons";
import { searchDocs, type DocsHit } from "@/lib/docs-search";
import { useProjectSlug } from "./useProjectSlug";

/**
 * Header search: files of the current project, projects on the home page, the documentation (pages and rules, with
 * suggestions while typing) on /docs pages. ⌘K / Ctrl+K and / focus it.
 */
export function HeaderSearch() {
  const t = useTranslations("layout.search");
  const router = useRouter();
  const pathname = usePathname();
  const slug = useProjectSlug();
  const onDocs = pathname === "/docs" || pathname.startsWith("/docs/");
  const ref = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState<DocsHit[] | null>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((document.activeElement as HTMLElement | null)?.tagName ?? "");

      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        ref.current?.focus();
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    setOpen(false);
    setQuery("");
  }, [pathname]);
  const loadIndex = () => {
    if (!onDocs || index) {
      return;
    }

    fetch("/api/docs/search")
      .then((r) => (r.ok ? (r.json() as Promise<DocsHit[]>) : []))
      .then(setIndex)
      .catch(() => setIndex([]));
  };
  const hits = onDocs && index ? searchDocs(index, query) : [];
  const go = (url: string) => {
    setOpen(false);
    router.push(url);
  };
  const label = onDocs ? t("docs") : slug ? t("files") : t("projects");

  return (
    <form
      className="search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        const q = query.trim();

        if (onDocs) {
          if (hits[active]) {
            go(hits[active].url);
          }

          return;
        }

        router.push(slug ? `/p/${encodeURIComponent(slug)}/code?view=files&q=${encodeURIComponent(q)}` : `/?q=${encodeURIComponent(q)}`);
      }}
    >
      <Search aria-hidden strokeWidth={1.75} />
      <input
        ref={ref}
        type="search"
        placeholder={label}
        aria-label={label}
        autoComplete="off"
        value={query}
        role={onDocs ? "combobox" : undefined}
        aria-expanded={onDocs ? open && hits.length > 0 : undefined}
        aria-controls={onDocs ? "docs-hits" : undefined}
        onFocus={() => {
          loadIndex();
          setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!onDocs || !hits.length) {
            return;
          }

          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => (a + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length);
          } else if (e.key === "Escape") {
            setOpen(false);
          }
        }}
      />
      <kbd>⌘K</kbd>
      {onDocs && open && hits.length > 0 && (
        <ul className="search-pop" id="docs-hits" role="listbox">
          {hits.map((h, i) => (
            <li key={h.url} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setActive(i)} onClick={() => go(h.url)}>
                <span className="label">{h.section}</span>
                <span className="t">{h.title}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
