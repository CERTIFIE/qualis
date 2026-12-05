import { CircleCheck, CircleMinus, CircleX } from "@/components/icons";
import { Badge } from "@/components/common/Badge";
import { type GateSummary } from "@/lib/solutions";

export function GateSummaryBadge({ gate }: { gate: GateSummary }) {
  if (gate.status === "none") {
    return (
      <Badge className="b-nd">
        <CircleMinus aria-hidden />
        No analysis
      </Badge>
    );
  }

  if (gate.status === "failed") {
    return (
      <Badge className="b-fail">
        <CircleX aria-hidden />
        {gate.failed.length} of {gate.analysed} failing
      </Badge>
    );
  }

  return (
    <Badge className="b-ok">
      <CircleCheck aria-hidden />
      {gate.analysed === 1 ? "Passed" : `All ${gate.analysed} passed`}
    </Badge>
  );
}
