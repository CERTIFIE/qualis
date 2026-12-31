import type { ReactNode } from "react";
import { Looks } from "@/components/shared/lib/looks";
import { useI18n } from "#i18n";

/** The title above the cards of the projects, with what `children` offers and the order of the cards. */
export function ProjectsTitle({ title, children }: { title: string; children?: ReactNode }) {
  const { t } = useI18n();

  return (
    <div className="mt-9 mb-3.5 flex flex-wrap items-baseline justify-between gap-3">
      <h2 className="text-[15px] font-medium">{title}</h2>
      <div className="flex flex-wrap items-center gap-3.5">
        {children}
        <span className={`${Looks.LABEL} flex flex-wrap items-center gap-1.5 text-[10.5px] text-faint phone:hidden`}>
          {t("projects.sorted")}
        </span>
      </div>
    </div>
  );
}
