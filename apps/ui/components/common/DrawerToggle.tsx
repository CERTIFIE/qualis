"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";

export function DrawerToggle({ count }: { count: number }) {
  const t = useTranslations("issues");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.getElementById("facets")?.classList.toggle("open", open);
  }, [open]);

  return (
    <button type="button" className="btn drawer-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="facets">
      {t("filters")}{count ? <span className="count">{count}</span> : null}
    </button>
  );
}
