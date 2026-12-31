"use client";

import { useRef, useState, type PointerEvent } from "react";
import { ClassNames } from "@/lib/class-names";
import { TrendSeries } from "@/lib/trend-series";
import type { TrendChartProps } from "../../types/trend-chart-props";
import { TrendDates } from "./components/TrendDates";
import { TrendPlot } from "./components/TrendPlot";
import { useI18n } from "#i18n";
import type { I18n } from "@/lib/i18n/i18n";

/** What is said under a chart without a line that goes anywhere. */
function hintOf({ last, flat }: TrendSeries, { t }: I18n): string | null {
  if (last === 0) {
    return t("trend.onlyOne");
  }

  return flat ? t("trend.noChange", { count: last + 1 }) : null;
}

/**
 * Soft area sparkline: thin accent line, very light fill, a domain fitted to the values (min–max plus padding) and a
 * light baseline. At rest a dot marks the latest analysis; on hover or focus a cursor, a dot and a read-out show the
 * date, the value and the change from the previous analysis (green when better, red when worse; neutral when
 * `better` is null). Arrow keys, Home and End move between analyses; the values are also listed for screen readers.
 */
export function AreaTrend({ points, format, label, better = null, big = false, inCard = false }: TrendChartProps) {
  const i18n = useI18n();
  const slider = useRef<HTMLInputElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState<number | null>(null);

  if (!points.length) {
    return null;
  }

  const series = new TrendSeries(points, format, i18n);
  const { last } = series;
  const at = index === null ? null : series.clamp(index);
  const hint = hintOf(series, i18n);
  const show = (i: number) => setIndex(series.clamp(i));
  const onPointerMove = (e: PointerEvent) => {
    const box = plot.current?.getBoundingClientRect();

    if (box) {
      show(Math.round(((e.clientX - box.left) / box.width) * last));
    }
  };

  return (
    <div
      data-slot="trend"
      className={ClassNames.join(
        "relative touch-pan-y rounded-sm outline-none",
        "has-[>input:focus-visible]:shadow-[0_0_0_2px_var(--bg),0_0_0_4px_var(--accent)]",
        inCard ? "mt-2" : "mt-2.5",
      )}
      onPointerMove={onPointerMove}
      onPointerLeave={() => document.activeElement !== slider.current && setIndex(null)}
    >
      {/* The keyboard and screen reader control: arrow keys, Home and End move between the analyses. */}
      <input
        ref={slider}
        type="range"
        className="sr-only"
        min={0}
        max={last}
        step={1}
        value={at ?? last}
        aria-label={series.summary(label)}
        aria-valuetext={series.text(at ?? last)}
        onFocus={() => show(index ?? last)}
        onBlur={() => setIndex(null)}
        onChange={(e) => show(Number(e.target.value))}
      />
      <TrendPlot ref={plot} series={series} index={at} better={better} big={big} inCard={inCard} />
      {big && <TrendDates series={series} />}
      {hint && (
        <div data-slot="trend-hint" className="mt-1 text-[11.5px] text-faint">
          {hint}
        </div>
      )}
      <span className="sr-only">{series.points.map((_, i) => series.text(i)).join("; ")}</span>
    </div>
  );
}
