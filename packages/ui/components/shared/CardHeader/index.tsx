import { CardLooks } from "../lib/card-looks";
import type { CardHeaderProps } from "./types/card-header-props";
import { DocLink } from "../DocLink";

export function CardHeader({ title, subtitle, action, docs }: CardHeaderProps) {
  return (
    <div className={CardLooks.HEADER}>
      <div>
        <h2 className={CardLooks.TITLE}>
          {title}
          {docs && <DocLink {...docs} />}
        </h2>
        {subtitle && <p className="mt-[3px] text-[12px] text-faint">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
