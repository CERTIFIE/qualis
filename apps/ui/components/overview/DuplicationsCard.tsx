import { useTranslations } from "next-intl";
import { Layers } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { Ring } from "@/components/common/Ring";
import { StatusBadge } from "@/components/common/StatusBadge";
import { fInt } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Duplications card: density of duplicated lines and the detection settings. */
export function DuplicationsCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const t = useTranslations("overview.duplications");
  const o = report.measures.overall;
  const nc = report.measures.newCode;
  const dupParams = report.analysis.parameters?.duplication;
  const testFiles = o.testCode?.files ?? 0;
  const dupDensity = isNew && nc ? nc.duplicatedLinesDensity : o.duplication.duplicatedLinesDensity;
  const dupLines = isNew && nc ? nc.duplicatedLines : o.duplication.duplicatedLines;

  return (
    <div className="card">
      <CardHeader title={t("title")} docs={{ href: "/docs/duplications", label: t("docs") }} subtitle={isNew ? t("newSubtitle") : t("subtitle")} />
      {dupParams && !dupParams.enabled ? (
        <Empty icon={Layers} title={t("offTitle")}>
          {t.rich("off", { code: (chunks) => <code>{chunks}</code> })}
        </Empty>
      ) : (
        <div className="card-bd grid justify-items-center gap-3 text-center">
          <Ring pct={dupDensity} size={108} stroke={7} color="var(--dup)" center={<><b>{dupDensity.toFixed(1)}%</b><small>{t("duplicated")}</small></>} label={t("ring", { value: dupDensity })} />
          <div className="text-[13px] text-muted">
            {t("lines", { count: fInt(dupLines) })}{!isNew && ` · ${t("blocksFiles", { blocks: fInt(o.duplication.duplicatedBlocks), files: fInt(o.duplication.duplicatedFiles) })}`}
          </div>
          {dupLines === 0 ? <StatusBadge status="passed" label={t("none")} /> : null}
          {dupLines === 0 && !isNew && dupParams ? (
            <p className="text-[12.5px] text-faint">
              {t("noneDetail", { tokens: fInt(dupParams.minTokens), lines: fInt(dupParams.minLines), files: o.files, filesText: fInt(o.files), ncloc: fInt(o.ncloc) })}
              {testFiles > 0 ? t("testFilesSkipped", { count: testFiles, countText: fInt(testFiles) }) : ""}. {t.rich("smaller", { code: (chunks) => <code>{chunks}</code> })}
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
