import { TagChips } from "@/components/shared/TagChips";
import type { CardHeadingProps } from "./types/card-heading-props";

/** The first line of a card: who it is about, and its quality gate. */
export function CardHeading({ avatar, name, tags = [], children, status }: CardHeadingProps) {
  return (
    <div className="flex items-start gap-3 pt-[18px] pr-[58px] pb-3.5 pl-5 phone:flex-wrap phone:pr-[52px] phone:pl-4">
      {avatar}
      <div className="min-w-0 flex-1">
        <div className="text-[13px] font-medium">{name}</div>
        <div className="mt-0.5 flex flex-wrap items-center gap-1 font-mono text-[11.5px] text-faint [&_svg]:size-3">
          {children}
        </div>
        {tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            <TagChips tags={tags} />
          </div>
        )}
      </div>
      {/* Narrow cards: the status gets a row of its own under the name instead of squeezing it. */}
      <span className="flex flex-col items-end gap-1 phone:-mt-1 phone:basis-full phone:flex-row phone:items-center phone:justify-start phone:pl-12">
        {status}
      </span>
    </div>
  );
}
