"use client";

import { useEffect, useRef } from "react";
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
        className="relative grid h-[max(560px,calc(100dvh-305px))] grid-cols-[minmax(0,1fr)_auto] grid-rows-[minmax(0,1fr)_auto] overflow-hidden phone:h-[max(560px,calc(100dvh-130px))] phone:grid-cols-1 phone:grid-rows-[minmax(0,1fr)_auto_auto]"
      >
        <div className="relative mt-[176px] mr-6 phone:mx-0 phone:mt-[136px]">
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
