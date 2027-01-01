import { TabsBar } from "@/components/shared/TabsBar";
import { ProjectLinks } from "@/lib/project-links";
import type { SolutionHeaderProps } from "../types/solution-header-props";
import { useI18n } from "#i18n";

/** The tabs of the pages of a solution that has compliance evidence. */
export function SolutionTabs({ solution, active }: Pick<SolutionHeaderProps, "solution" | "active">) {
  const { t } = useI18n();

  return (
    <TabsBar
      label={t("solution.solution")}
      tabs={[
        {
          tab: "overview",
          text: t("page.overview"),
          href: ProjectLinks.toSolution(solution.id),
          count: null,
          isCurrent: active === "overview",
        },
        {
          tab: "evidence",
          text: t("page.evidence"),
          href: ProjectLinks.toSolution(solution.id, "evidence"),
          count: solution.evidence,
          isCurrent: active === "evidence",
        },
      ]}
    />
  );
}
