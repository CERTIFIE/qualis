import { CircleCheck, CircleMinus, CircleX, type Icon } from "@/components/icons";

export type Status = "passed" | "failed" | "no-data";

const STATUS: Record<Status, { cls: string; icon: Icon; label: string }> = {
  passed: { cls: "b-ok", icon: CircleCheck, label: "Passed" },
  failed: { cls: "b-fail", icon: CircleX, label: "Failed" },
  "no-data": { cls: "b-nd", icon: CircleMinus, label: "No data" },
};

/** Status always pairs a colour with an icon and a word. */
export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  const s = STATUS[status];
  const Icon = s.icon;

  return (
    <span className={`badge ${s.cls}`}>
      <Icon aria-hidden strokeWidth={1.75} />
      {label ?? s.label}
    </span>
  );
}
