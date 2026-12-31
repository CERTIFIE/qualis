"use client";

import { useRouter } from "next/navigation";
import { Looks } from "@/components/shared/lib/looks";
import { useParamsLink } from "@/components/shared/lib/use-params-link";
import type { AnalysisSelectProps } from "./types/analysis-select-props";
import { useI18n } from "#i18n";

/** Select of the analysis to show (history), as ?a=<id>; the latest one needs no parameter. */
export function AnalysisSelect({ options, current }: AnalysisSelectProps) {
  const { t } = useI18n();
  const router = useRouter();
  const { linkWith } = useParamsLink();

  return (
    <label className="hidden gap-1 sm:grid">
      <span className={`${Looks.LABEL} text-[10px] text-faint`}>{t("term.analysis")}</span>
      <select
        value={current}
        className="h-9 w-full rounded-md border border-line bg-bg px-2.5 text-[13px] text-fg"
        onChange={(e) => router.push(linkWith({ a: e.target.value === options[0]?.id ? null : e.target.value }))}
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
