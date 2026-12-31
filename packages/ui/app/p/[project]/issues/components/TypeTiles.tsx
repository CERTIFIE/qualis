import Link from "next/link";
import { Looks } from "@/components/shared/lib/looks";
import { TileLooks } from "@/components/shared/lib/tile-looks";
import { CardGrid } from "@/components/shared/CardGrid";
import { IssueIcons } from "@/components/shared/lib/issue-icons";
import { ClassNames } from "@/lib/class-names";
import type { IssuesView } from "@/lib/issues-view";
import { Vocabulary } from "@/lib/vocabulary";
import { useI18n } from "#i18n";

/** The issues of each type, as large buttons that filter by it. */
export function TypeTiles({ view }: { view: IssuesView }) {
  const { t, format } = useI18n();
  const counts = view.counts("type");

  return (
    <CardGrid columns="4" className="mb-5">
      {Vocabulary.ISSUE_TYPES.map((type) => {
        const Icon = IssueIcons.TYPE[type];
        const isSelected = view.filters.type.includes(type);

        return (
          <Link
            key={type}
            href={view.toggleLink("type", type)}
            className={ClassNames.join(
              TileLooks.BOX,
              "gap-2.5",
              isSelected ? `bg-soft shadow-[inset_0_0_0_1px_var(--fg)] ${Looks.LIFT_MOVE}` : `bg-bg ${Looks.LIFT}`,
            )}
            aria-pressed={isSelected}
            scroll={false}
          >
            <div className={TileLooks.TOP}>
              <Icon aria-hidden strokeWidth={1.75} />
              <span className={TileLooks.LABEL}>{t(`type.${type}.plural`)}</span>
            </div>
            <div className={TileLooks.VALUE}>{format.integer(counts.get(type) ?? 0)}</div>
          </Link>
        );
      })}
    </CardGrid>
  );
}
