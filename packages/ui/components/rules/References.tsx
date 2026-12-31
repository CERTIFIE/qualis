import type { Reference } from "@qualis/schema";
import { ExternalLink } from "@/lib/icons";

/** The sources of a rule. */
export function References({ references }: { references: Reference[] }) {
  return (
    <ul className="grid gap-2">
      {references.map((r) => (
        <li key={r.url}>
          <a
            href={r.url}
            className="grid grid-cols-[auto_1fr_auto] items-start gap-2.5 rounded-md border border-line px-3 py-2.5 text-[12.5px] hover:bg-soft"
            target="_blank"
            rel="noreferrer"
          >
            <span className="rounded-sm border-[0.5px] border-line-strong px-[5px] py-px font-mono text-[9.5px] tracking-[0.06em] whitespace-nowrap text-muted uppercase">
              {r.publisher}
            </span>
            <span className="leading-[1.45] text-fg">
              {r.title}
              {r.id && <span className="block font-mono text-[11px] text-faint">{r.id}</span>}
            </span>
            <ExternalLink className="size-[13px] text-faint" aria-hidden strokeWidth={1.75} />
          </a>
        </li>
      ))}
    </ul>
  );
}
