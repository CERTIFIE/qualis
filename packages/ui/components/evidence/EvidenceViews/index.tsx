import { Card } from "@/components/shared/Card";
import { Empty } from "@/components/shared/Empty";
import { Note } from "@/components/shared/Note";
import { PageWidth } from "@/components/shared/PageWidth";
import { Rich } from "@/components/shared/Rich";
import { ShieldCheck, TriangleAlert } from "@/lib/icons";
import { EvidenceStage } from "../EvidenceStage";
import type { EvidenceViewsProps } from "./types/evidence-views-props";
import { useI18n } from "#i18n";

/** The compliance evidence of a project or a solution, or how to make the first one. */
export function EvidenceViews({ evidence, unreadable }: EvidenceViewsProps) {
  const { t } = useI18n();

  return (
    <PageWidth>
      {unreadable > 0 && (
        <div className="mb-3.5">
          <Note warn icon={TriangleAlert}>
            {t("evidence.unreadable", { count: unreadable })}
          </Note>
        </div>
      )}
      {evidence.length > 0 ? (
        <EvidenceStage evidence={evidence} />
      ) : (
        <Card>
          <Empty icon={ShieldCheck} title={t("evidence.none")}>
            <Rich message="evidence.noneHint" />
          </Empty>
        </Card>
      )}
    </PageWidth>
  );
}
