import { Empty } from "@/components/shared/Empty";
import { Folders } from "@/lib/icons";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** In place of the projects, when none of the solution has an analysis. */
export function NoSolutionProjects() {
  const { t } = useI18n();

  return (
    <Empty icon={Folders} title={t("solution.empty")}>
      <Rich message="solution.emptyHint" />
    </Empty>
  );
}
