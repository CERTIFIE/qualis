"use client";

import { useEffect } from "react";

/** Scrolls the highlighted line into view once, when the page opens on a line or an issue. */
export function ScrollToLine({ line }: { line: number }) {
  useEffect(() => {
    const row = document.getElementById(`L${line}`);

    if (row) {
      window.scrollTo({ top: window.scrollY + row.getBoundingClientRect().top - window.innerHeight / 3 });
    }
  }, [line]);

  return null;
}
