import { useTranslations } from "next-intl";
import Link from "next/link";
import { GitBranch } from "@/components/icons";
import { Empty } from "@/components/common/Empty";
import { GateCard } from "./GateCard";
import type { OverviewCardProps } from "./model";
import { ScopeBar } from "./ScopeBar";

/** Overview of the new code when the analysis has none: the gate and a way back to the overall code. */
export function NoNewCode(props: OverviewCardProps) {
  const t = useTranslations("overview.noNewCode");

  return (
    <>
      <ScopeBar {...props} />
      <div className="cards split-7-5">
        <GateCard report={props.report} />
        <div className="card grid content-center">
          <Empty icon={GitBranch} title={t("title")}>
            {t.rich("body", { code: (chunks) => <code>{chunks}</code>, i: (chunks) => <i>{chunks}</i> })}
          </Empty>
          <div className="px-5 pb-6 text-center">
            <Link className="btn primary" href={props.links.self({ scope: "overall" })}>
              {t("showOverall")}
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
