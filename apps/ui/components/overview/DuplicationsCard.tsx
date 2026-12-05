

import { Layers } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { Ring } from "@/components/common/Ring";
import { StatusBadge } from "@/components/common/StatusBadge";
import { fInt } from "@/lib/format";
import { type OverviewCardProps } from "./model";

/** Duplications card: density of duplicated lines and the detection settings. */
export function DuplicationsCard({ report, isNew }: Omit<OverviewCardProps, "links">) {
  const o = report.measures.overall;
  const nc = report.measures.newCode;
  const dupParams = report.analysis.parameters?.duplication;
  const testFiles = o.testCode?.files ?? 0;
  const dupDensity = isNew && nc ? nc.duplicatedLinesDensity : o.duplication.duplicatedLinesDensity;
  const dupLines = isNew && nc ? nc.duplicatedLines : o.duplication.duplicatedLines;

  return (
    <div className="card">
      <CardHeader title="Duplications" docs={{ href: "/docs/duplications", label: "How duplications are detected" }} subtitle={isNew ? "New lines in duplicated blocks" : "Duplicated lines over all lines"} />
      {dupParams && !dupParams.enabled ? (
        <Empty icon={Layers} title="Duplication detection is off">
          The configuration sets <code>duplication.enabled</code> to false, so this analysis did not look for duplicated blocks. Remove it to measure them.
        </Empty>
      ) : (
        <div className="card-bd grid justify-items-center gap-3 text-center">
          <Ring pct={dupDensity} size={108} stroke={7} color="var(--dup)" center={<><b>{dupDensity.toFixed(1)}%</b><small>duplicated</small></>} label={`Duplicated lines ${dupDensity}%`} />
          <div className="text-[13px] text-muted">
            {fInt(dupLines)} lines{!isNew && ` · ${fInt(o.duplication.duplicatedBlocks)} blocks · ${fInt(o.duplication.duplicatedFiles)} files`}
          </div>
          {dupLines === 0 ? <StatusBadge status="passed" label="No duplicated blocks" /> : null}
          {dupLines === 0 && !isNew && dupParams ? (
            <p className="text-[12.5px] text-faint">
              No block of at least {fInt(dupParams.minTokens)} tokens and {fInt(dupParams.minLines)} lines repeats in the {fInt(o.files)} source {o.files === 1 ? "file" : "files"} ({fInt(o.ncloc)} lines of code)
              {testFiles > 0 ? `; the ${fInt(testFiles)} test ${testFiles === 1 ? "file is" : "files are"} not compared` : ""}. Smaller blocks count with a lower <code>duplication.minTokens</code>.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}
