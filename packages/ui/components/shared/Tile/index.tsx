import Link from "next/link";
import { TrendChart } from "@/components/charts/TrendChart";
import { Looks } from "../lib/looks";
import { TileLooks } from "../lib/tile-looks";
import { ToneColors } from "../lib/tone-colors";
import type { TileProps } from "./types/tile-props";

/** The visual under the number: the one given, or the trend when there is a history. */
function visualOf({ visual, trend, trendFormat = "int", label, better = null }: TileProps) {
  return (
    visual ?? (trend?.length ? <TrendChart points={trend} format={trendFormat} label={label} better={better} /> : null)
  );
}

/**
 * A number with its label. With a visual, which has controls of its own, only the label is the link; without, the whole
 * tile is.
 */
export function Tile(props: TileProps) {
  const { icon: Icon, label, value, sub, href, delta } = props;
  const visual = visualOf(props);
  const head = (
    <>
      <div className={TileLooks.TOP}>
        <Icon aria-hidden />
        <span className={TileLooks.LABEL}>
          {href && visual ? (
            <Link href={href} className="hover:text-fg hover:underline hover:underline-offset-[3px]">
              {label}
            </Link>
          ) : (
            label
          )}
        </span>
        {delta && (
          <span className={`${Looks.LABEL} ml-auto text-[10.5px] phone:hidden ${ToneColors.TEXT[delta.tone]}`}>
            {delta.text}
          </span>
        )}
      </div>
      <div className={TileLooks.VALUE}>{value}</div>
      {sub && <div className="mt-1.5 truncate text-[12px] text-faint">{sub}</div>}
    </>
  );

  if (visual) {
    return (
      <div data-slot="tile" className={`${TileLooks.BOX} gap-1.5 bg-bg`}>
        {head}
        {visual}
      </div>
    );
  }

  return href ? (
    <Link href={href} data-slot="tile" className={`${TileLooks.BOX} gap-2.5 bg-bg ${Looks.LIFT}`}>
      {head}
    </Link>
  ) : (
    <div data-slot="tile" className={`${TileLooks.BOX} gap-2.5 bg-bg`}>
      {head}
    </div>
  );
}
