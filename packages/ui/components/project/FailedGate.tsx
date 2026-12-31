import type { QualityGateResult } from "@qualis/schema";
import { CircleX } from "@/lib/icons";
import { Rich } from "@/components/shared/Rich";

/** How many conditions of the quality gate failed, and on which gate; nothing when it passed. */
export function FailedGate({ gate }: { gate: QualityGateResult }) {
  if (gate.status !== "failed") {
    return null;
  }

  return (
    <div className="mt-1.5 max-w-[680px] text-[13px] flex items-center gap-1.5 text-danger">
      <CircleX aria-hidden className="size-3.5" />
      <Rich
        message="gate.conditionsFailed"
        params={{
          failed: gate.conditions.filter((c) => c.status === "failed").length,
          count: gate.conditions.length,
          gate: gate.name,
        }}
        tags={{ b: (text) => <b className="font-medium">{text}</b> }}
      />
    </div>
  );
}
