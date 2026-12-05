"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * The rendered Markdown of a page, with the behaviour the static site gives it: code tabs, copy buttons, the filters
 * of the rule catalog, and links to other /docs pages that navigate inside the app.
 */
export function DocsBody({ html }: { html: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const root = ref.current;

    if (!root) {
      return;
    }

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const copy = target.closest<HTMLButtonElement>("[data-copy-code]");

      if (copy) {
        const block = copy.closest(".doc-code");
        const pre = block?.querySelector<HTMLElement>("pre:not([hidden])");

        if (pre) {
          void navigator.clipboard?.writeText(pre.innerText).then(() => {
            const label = copy.querySelector(".copy-label");

            if (!label) {
              return;
            }

            label.textContent = "Copied";
            setTimeout(() => (label.textContent = "Copy"), 1500);
          });
        }

        return;
      }

      const tab = target.closest<HTMLButtonElement>(".tab-btn");

      if (tab) {
        const block = tab.closest("[data-tabs]");

        for (const b of block?.querySelectorAll<HTMLButtonElement>(".tab-btn") ?? []) {
          b.setAttribute("aria-selected", String(b === tab));
        }

        for (const p of block?.querySelectorAll<HTMLElement>("[data-panel]") ?? []) {
          p.hidden = p.dataset.panel !== tab.dataset.tab;
        }

        return;
      }

      const link = target.closest<HTMLAnchorElement>("a[href^='/']");

      if (link && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
        e.preventDefault();
        router.push(link.getAttribute("href")!);
      }
    };
    // Rule catalog (All rules): text, language, type and severity filters.
    const filters = [...root.querySelectorAll<HTMLInputElement | HTMLSelectElement>("[data-filter]")];
    const rows = [...root.querySelectorAll<HTMLElement>("[data-rule]")];
    const count = root.querySelector("#rule-count");
    const filter = () => {
      const value = (name: string) => filters.find((f) => f.dataset.filter === name)?.value.trim().toLowerCase() ?? "";
      const words = value("text").split(/\s+/).filter(Boolean);
      const [plugin, type, severity] = [value("plugin"), value("type"), value("severity")];
      let shown = 0;

      for (const row of rows) {
        const ok =
          words.every((w) => row.dataset.search?.includes(w)) &&
          (!plugin || row.dataset.plugin === plugin) &&
          (!type || row.dataset.type === type) &&
          (!severity || row.dataset.severity === severity);

        row.hidden = !ok;

        if (ok) {
          shown++;
        }
      }

      if (count) {
        count.textContent = String(shown);
      }
    };

    root.addEventListener("click", onClick);

    for (const f of filters) {
      f.addEventListener("input", filter);
    }

    return () => {
      root.removeEventListener("click", onClick);

      for (const f of filters) {
        f.removeEventListener("input", filter);
      }
    };
  }, [html, router]);

  return <div ref={ref} className="doc-prose" dangerouslySetInnerHTML={{ __html: html }} />;
}
