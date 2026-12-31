import { Card } from "@/components/shared/Card";
import { AnalyzeSnippet } from "@/components/AnalyzeSnippet";
import { Folder } from "@/lib/icons";
import { Empty } from "@/components/shared/Empty";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The Projects page when no folder has an analysis. */
export function NoProjects() {
  const { t } = useI18n();

  return (
    <Card>
      <Empty icon={Folder} title={t("projects.none")}>
        <Rich message="projects.noneHint" params={{ command: "qualis ui <folder>" }} />
      </Empty>
      <div className="mx-auto max-w-[640px] px-5 pb-6">
        <AnalyzeSnippet />
      </div>
    </Card>
  );
}
