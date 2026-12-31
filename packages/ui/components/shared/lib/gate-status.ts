import { CircleCheck, CircleMinus, CircleX, type Icon } from "@/lib/icons";
import type { BadgeTone } from "../types/badge-props";

export type Status = "passed" | "failed" | "no-data";

/** How the status of a quality gate, or of one of its conditions, looks: always a colour with an icon, beside a word. */
export class GateStatus {
  static readonly BADGE: Readonly<Record<Status, { tone: BadgeTone; icon: Icon }>> = {
    passed: { tone: "ok", icon: CircleCheck },
    failed: { tone: "fail", icon: CircleX },
    "no-data": { tone: "faint", icon: CircleMinus },
  };
  private static readonly PILL_BOX =
    "inline-flex h-9 items-center gap-2 rounded-lg border pr-3.5 pl-[11px] text-[14px] font-medium whitespace-nowrap [a&]:hover:brightness-98 [&_svg]:size-[18px]";
  /** The pill of a whole gate, in the headers. */
  static readonly PILL: Readonly<Record<"passed" | "failed" | "none", { className: string; icon: Icon }>> = {
    passed: { className: `${GateStatus.PILL_BOX} border-good/45 bg-good-soft text-good`, icon: CircleCheck },
    failed: { className: `${GateStatus.PILL_BOX} border-danger/45 bg-danger-soft text-danger`, icon: CircleX },
    none: { className: `${GateStatus.PILL_BOX} border-line-strong bg-bg text-faint`, icon: CircleMinus },
  };
}
