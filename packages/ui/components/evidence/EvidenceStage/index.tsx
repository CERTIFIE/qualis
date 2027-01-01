"use client";

import { useEffect, useRef } from "react";
import { ClassNames } from "@/lib/class-names";
import type { EvidenceView } from "@/lib/projects/evidence-view";
import { EvidenceSheet } from "./components/EvidenceSheet";
import { StageBar } from "./components/StageBar";
import { TimeLine } from "./components/TimeLine";
import { DepthLooks } from "./lib/depth-looks";
import { TimeKeys } from "./lib/time-keys";
import { useFlight } from "./lib/use-flight";
import { useI18n } from "#i18n";

/**
 * The compliance evidence one behind the other, the latest in front: going back in time, each one flies past the
 * reader and the older ones come forward. Nothing moves unless the reader asks.
 */
export function EvidenceStage({ evidence }: { evidence: readonly EvidenceView[] }) {
  const { t } = useI18n();
  const stage = useRef<HTMLElement>(null);
  const { flight, flyTo } = useFlight(evidence.length);
  const current = evidence[flight.place];

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const steps = TimeKeys.steps(event, stage.current);

      if (steps !== undefined) {
        event.preventDefault();
        flyTo(flight.goal + steps);
      }
    };

    window.addEventListener("keydown", onKey);

    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <>
      <section
        ref={stage}
        aria-label={t("evidence.overTime")}
        className="relative -mt-6 grid h-[max(584px,calc(100dvh-281px))] grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)_auto] overflow-hidden pt-6 phone:h-[max(584px,calc(100dvh-106px))] phone:grid-cols-1 phone:grid-rows-[minmax(0,1fr)_auto_auto]"
      >
        <div
          data-slot="evidence-pile"
          className={ClassNames.join(
            "relative mr-6 transition-[margin] duration-550 ease-smooth motion-reduce:transition-none phone:mx-0",
            DepthLooks.roomFor(evidence.length - 1 - flight.place),
          )}
        >
          {/* The oldest first: a newer sheet covers the ones behind it. */}
          {evidence
            .map((one, i) => ({ one, i, depth: i - flight.place }))
            .filter(({ depth }) => DepthLooks.isOnStage(depth))
            .reverse()
            .map(({ one, i, depth }) => (
              <EvidenceSheet key={`${one.project}/${one.id}`} evidence={one} depth={depth} onChoose={() => flyTo(i)} />
            ))}
        </div>
        <TimeLine evidence={evidence} place={flight.place} flyTo={flyTo} />
        {current && <StageBar evidence={current} count={evidence.length} flight={flight} flyTo={flyTo} />}
      </section>
      <p className="mt-3 text-[13px] text-muted phone:hidden">{t("evidence.howTo")}</p>
    </>
  );
}
