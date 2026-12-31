import type { ReactNode } from "react";
import { CircleCheck, CircleX } from "@/lib/icons";

/** The outcome of the quality gates in words, under the heading of the card. */
export function CardLine({ isGood, children }: { isGood: boolean; children: ReactNode }) {
  const Icon = isGood ? CircleCheck : CircleX;

  return (
    <div
      className={`flex items-baseline gap-1.5 px-5 pb-3 text-[12.5px] phone:px-4 ${isGood ? "text-good" : "text-danger"}`}
    >
      <Icon className="relative top-0.5 size-[13px]" aria-hidden />
      <span>{children}</span>
    </div>
  );
}
