import Link from "next/link";
import type { DependencyVulnerability } from "@qualis/schema";
import { useTranslations } from "next-intl";
import { ShieldCheck, TriangleAlert } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";
import { Empty } from "@/components/common/Empty";
import { fInt } from "@/lib/format";
import { VulnerabilityRow } from "./VulnerabilityRow";

const rowKey = (v: DependencyVulnerability) => `${v.ecosystem}:${v.package}@${v.version}:${v.id}`;

/** The known vulnerabilities, open ones first, then the accepted ones; or why there are none. */
export function VulnerabilitiesCard({ open, accepted, packages, problems, onlyPath, allHref }: { open: DependencyVulnerability[]; accepted: DependencyVulnerability[]; packages: number; problems: number; onlyPath: string | undefined; allHref: string }) {
  const t = useTranslations("dependencies.vulnerabilities");

  return (
    <div className="card mt">
      <CardHeader
        title={t("title", { count: open.length, value: fInt(open.length) })}
        subtitle={onlyPath ? <>{t.rich("inPath", { path: onlyPath, mono: (chunks) => <span className="mono">{chunks}</span>, link: (chunks) => <Link href={allHref}>{chunks}</Link> })}</> : t("merged")}
      />
      {open.length + accepted.length ? (
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{t("package")}</th>
                <th>{t("vulnerability")}</th>
                <th>{t("severity")}</th>
                <th>{t("fixedIn")}</th>
                <th>{t("sources")}</th>
              </tr>
            </thead>
            <tbody>
              {[...open, ...accepted].map((v) => (
                <VulnerabilityRow key={rowKey(v)} v={v} />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty icon={problems ? TriangleAlert : ShieldCheck} title={problems ? t("noneCheckedTitle") : t("noneTitle")}>
          {problems ? t("noneChecked") : t("none", { packages: fInt(packages) })}
        </Empty>
      )}
    </div>
  );
}
