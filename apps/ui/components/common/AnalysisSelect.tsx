"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";

/** Select of the analysis to show (history), as ?a=<id>. */
export function AnalysisSelect({ options, current }: { options: Array<{ id: string; label: string }>; current: string }) {
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  return (
    <label className="hidden gap-1 sm:grid">
      <span className="label text-[10px]">{t("analysis")}</span>
      <select
        value={current}
        className="h-9 w-full rounded-md border border-line bg-bg px-2.5 text-[13px] text-fg"
        onChange={(e) => {
          const next = new URLSearchParams(params.toString());

          if (e.target.value === options[0]?.id) {
            next.delete("a");
          } else {
            next.set("a", e.target.value);
          }

          const qs = next.toString();

          router.push(qs ? `${pathname}?${qs}` : pathname);
        }}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
