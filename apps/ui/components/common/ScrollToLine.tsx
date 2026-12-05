"use client";

import { useEffect } from "react";

/** Scrolls the highlighted line into view once, when the page opens on a line or an issue. */
export function ScrollToLine({ line }: { line: number }) {
  useEffect(() => {
    const el = document.getElementById(`L${line}`);

    if (!el) {
      return;
    }

    const r = el.getBoundingClientRect();

    window.scrollTo({ top: window.scrollY + r.top - window.innerHeight / 3 });
  }, [line]);

  return null;
}
