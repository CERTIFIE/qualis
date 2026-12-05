import type { ReactNode } from "react";
import Link from "next/link";
import { type Icon } from "@/components/icons";
import { TrendChart, type TrendFormat as ChartFormat } from "@/components/TrendChart";

export function Tile({
  icon: Icon,
  label,
  value,
  sub,
  href,
  delta,
  trend,
  trendFormat = "int",
  better = null,
  visual,
}: {
  icon: Icon;
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  href?: string;
  delta?: { text: string; tone: "good" | "bad" | "flat" } | null;
  /** History under the number, oldest first. */
  trend?: Array<{ date: string; value: number }> | undefined;
  trendFormat?: ChartFormat;
  /** Which direction of change is an improvement, for the colour of the change in the read-out. */
  better?: "lower" | "higher" | null;
  /** Another compact visual under the number (meters), instead of a trend. */
  visual?: ReactNode;
}) {
  const withTrend = (!!trend && trend.length > 0) || !!visual;
  const head = (
    <>
      <div className="tile-top">
        <Icon aria-hidden />
        <span className="tile-l">
          {href && withTrend ? (
            <Link href={href} className="tile-link">
              {label}
            </Link>
          ) : (
            label
          )}
        </span>
        {delta && <span className={`delta ${delta.tone}`}>{delta.text}</span>}
      </div>
      <div className="tile-v">{value}</div>
      {sub && <div className="tile-s">{sub}</div>}
    </>
  );

  if (withTrend) {
    return (
      <div className="tile has-spark">
        {head}
        {visual ?? <TrendChart points={trend!} format={trendFormat} label={label} better={better} />}
      </div>
    );
  }

  return href ? (
    <Link href={href} className="tile">
      {head}
    </Link>
  ) : (
    <div className="tile">{head}</div>
  );
}
