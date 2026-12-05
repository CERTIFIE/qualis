import { ExternalLink } from "@/components/icons";
import type { Reference } from "@qualis/schema";

export function References({ references }: { references: Reference[] }) {
  return (
    <ul className="refs">
      {references.map((r) => (
        <li key={r.url}>
          <a href={r.url} target="_blank" rel="noreferrer">
            <span className="pub">{r.publisher}</span>
            <span className="t">
              {r.title}
              {r.id && <span className="rid">{r.id}</span>}
            </span>
            <ExternalLink aria-hidden strokeWidth={1.75} />
          </a>
        </li>
      ))}
    </ul>
  );
}
