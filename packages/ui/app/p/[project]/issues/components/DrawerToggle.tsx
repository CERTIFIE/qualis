"use client";

import { useEffect, useState } from "react";
import { Looks } from "@/components/shared/lib/looks";
import { Count } from "@/components/shared/Count";
import { useI18n } from "#i18n";

/** Opens and closes the filters on a small screen; the count is the number of filters in use. */
export function DrawerToggle({ count }: { count: number }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.getElementById("facets")?.classList.toggle("open", open);
  }, [open]);

  return (
    <button
      type="button"
      className={`${Looks.BUTTON} not-tablet:hidden`}
      onClick={() => setOpen((v) => !v)}
      aria-expanded={open}
      aria-controls="facets"
    >
      {t("issues.filters")}
      {count ? <Count>{count}</Count> : null}
    </button>
  );
}
