"use client";

import { useEffect, useState } from "react";

export function DrawerToggle({ count }: { count: number }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.getElementById("facets")?.classList.toggle("open", open);
  }, [open]);

  return (
    <button type="button" className="btn drawer-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="facets">
      Filters{count ? <span className="count">{count}</span> : null}
    </button>
  );
}
