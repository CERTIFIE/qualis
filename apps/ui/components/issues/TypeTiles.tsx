import { useTranslations } from "next-intl";
import Link from "next/link";
import { TypeIcon } from "@/components/common/TypeIcon";
import { fInt } from "@/lib/format";
import { type IssuesView } from "@/lib/issues-view";
import { ISSUE_TYPES } from "@/lib/vocab";

/** One tile per issue type; a tile toggles the type filter. */
export function TypeTiles({ view }: { view: IssuesView }) {
  const tv = useTranslations("vocab.type");
  const { counts, filters: f, toggle } = view;

  return (
    <div className="cards g4 mb-5">
      {ISSUE_TYPES.map((type) => {
        const on = f.type.includes(type);

        return (
          <Link key={type} href={toggle("type", type)} className="tile" aria-pressed={on} style={on ? { background: "var(--soft)", boxShadow: "inset 0 0 0 1px var(--fg)" } : undefined} scroll={false}>
            <div className="tile-top">
              <TypeIcon type={type} />
              <span className="tile-l">{tv(`${type}.plural`)}</span>
            </div>
            <div className="tile-v">{fInt(counts.type.get(type) ?? 0)}</div>
          </Link>
        );
      })}
    </div>
  );
}
