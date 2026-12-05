import Link from "next/link";
import { GitBranch } from "@/components/icons";
import { Empty } from "@/components/common/Empty";
import { GateCard } from "./GateCard";
import type { OverviewCardProps } from "./model";
import { ScopeBar } from "./ScopeBar";

/** Overview of the new code when the analysis has none: the gate and a way back to the overall code. */
export function NoNewCode(props: OverviewCardProps) {
  return (
    <>
      <ScopeBar {...props} />
      <div className="cards split-7-5">
        <GateCard report={props.report} />
        <div className="card grid content-center">
          <Empty icon={GitBranch} title="No new code to measure">
            This analysis has no new-code reference, so there is nothing to compare with. New code is measured on branches and pull requests, against <code>origin/HEAD</code> or{" "}
            <code>newCode.reference</code>; the new-code conditions of the gate report <i>no data</i>.
          </Empty>
          <div className="px-5 pb-6 text-center">
            <Link className="btn primary" href={props.links.self({ scope: "overall" })}>
              Show overall code
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
