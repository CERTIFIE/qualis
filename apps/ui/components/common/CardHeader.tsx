import type { ReactNode } from "react";
import { DocLink } from "./DocLink";

export function CardHeader({
  title,
  subtitle,
  action,
  docs,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  /** The documentation of the card's concept, as a "?" after the title. */
  docs?: { href: string; label: string };
}) {
  return (
    <div className="card-hd">
      <div>
        <h2>
          {title}
          {docs && <DocLink {...docs} />}
        </h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
