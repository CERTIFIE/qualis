"use client";

import { useRef, type ReactNode } from "react";
import { Geometry } from "@/lib/geometry";
import { useChoicePlace } from "./lib/use-choice-place";

/**
 * The frame of a segmented control; its choices are links or buttons with the look `Looks.SEGMENT`. The background of
 * the choice made slides to the next one.
 */
export function Segmented({ label, children }: { label: string; children: ReactNode }) {
  const frame = useRef<HTMLFieldSetElement>(null);
  const place = useChoicePlace(frame);

  return (
    <fieldset
      ref={frame}
      className="group/switch relative isolate inline-flex max-w-full min-w-0 overflow-x-auto overflow-y-hidden rounded-switch border border-line bg-bg p-(--switch-gap) [scrollbar-width:none]"
      aria-label={label}
      data-placed={place ? "" : undefined}
    >
      {place && (
        <i
          className="absolute inset-y-(--switch-gap) left-0 -z-1 rounded-(--choice-radius) bg-choice transition-[transform,width] duration-(--dur) ease-smooth motion-reduce:transition-none"
          {...Geometry.of({ transform: `translateX(${place.left}px)`, width: place.width })}
          aria-hidden
        />
      )}
      {children}
    </fieldset>
  );
}
