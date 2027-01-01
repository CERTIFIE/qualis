import { TabsBar } from "@/components/shared/TabsBar";
import { ProjectTabs } from "../lib/project-tabs";
import type { ProjectTabsBarProps } from "./types/project-tabs-bar-props";
import { useI18n } from "#i18n";

/** The tabs of the pages of a project. */
export function ProjectTabsBar({ project, report, active, analysisParam }: ProjectTabsBarProps) {
  const { t } = useI18n();
  const tabs = ProjectTabs.of(project, report, analysisParam).map((one) => ({
    ...one,
    text: t(`page.${one.tab}`),
    isCurrent: one.tab === active,
  }));

  return <TabsBar label={t("projects.project")} tabs={tabs} />;
}
