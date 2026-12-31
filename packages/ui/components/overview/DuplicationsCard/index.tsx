import { Card } from "@/components/shared/Card";
import { Layers } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Empty } from "@/components/shared/Empty";
import type { OverviewView } from "@/lib/overview-view";
import { DuplicationFigures } from "./components/DuplicationFigures";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

export function DuplicationsCard({ view }: { view: OverviewView }) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader
        title={t("term.duplications")}
        docs={{ href: "/docs/duplications", label: t("help.duplications") }}
        subtitle={view.isNew ? t("duplications.newLines") : t("duplications.allLines")}
      />
      {view.report.analysis.parameters?.duplication.enabled === false ? (
        <Empty icon={Layers} title={t("duplications.off")}>
          <Rich message="duplications.offHint" />
        </Empty>
      ) : (
        <DuplicationFigures view={view} />
      )}
    </Card>
  );
}
