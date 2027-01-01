import type { SolutionTab } from "../types/solution-tab";

const COLOUR = { failed: "bg-danger", passed: "bg-good", none: "bg-line-strong" } as const;

/** The quality gate of a project as a dot; its meaning is always in words too. */
export function GateDot({ gate }: { gate: NonNullable<SolutionTab["gate"]> }) {
  return <i className={`size-[7px] flex-none rounded-full ${COLOUR[gate]}`} aria-hidden />;
}
