import Link from "next/link";
import { TypeIcon } from "@/components/common/TypeIcon";
import { fInt } from "@/lib/format";
import { type IssuesView } from "@/lib/issues-view";
import { ISSUE_TYPES, TYPE_LABEL } from "@/lib/vocab";

/** One tile per issue type; a tile toggles the type filter. */
export function TypeTiles({ view }: { view: IssuesView }) {
  const { counts, filters: f, toggle } = view;

  return (
    <div className="cards g4 mb-5">
      {ISSUE_TYPES.map((t) => {
        const on = f.type.includes(t);

        return (
          <Link key={t} href={toggle("type", t)} className="tile" aria-pressed={on} style={on ? { background: "var(--soft)", boxShadow: "inset 0 0 0 1px var(--fg)" } : undefined} scroll={false}>
            <div className="tile-top">
              <TypeIcon type={t} />
              <span className="tile-l">{TYPE_LABEL[t].plural}</span>
            </div>
            <div className="tile-v">{fInt(counts.type.get(t) ?? 0)}</div>
          </Link>
        );
      })}
    </div>
  );
}
