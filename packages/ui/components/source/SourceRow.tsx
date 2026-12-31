import Link from "next/link";
import type { SourceLine } from "./types/source-line";
import { SourcePiece } from "./SourcePiece";
import { useI18n } from "#i18n";

/** A line of the source: its number, the marks in the gutters, the code; code-looks.ts draws them. */
export function SourceRow({ line, href, isTarget }: { line: SourceLine; href: string; isTarget: boolean }) {
  const { t } = useI18n();
  const { number, pieces, coverage, isDuplicated, isNew, hasIssue } = line;

  return (
    <tr
      id={`L${number}`}
      data-coverage={coverage?.state}
      data-duplicated={isDuplicated || undefined}
      data-new={isNew || undefined}
      data-target={isTarget || undefined}
      data-marked={hasIssue || undefined}
    >
      <td>
        <Link href={href} scroll={false}>
          {number}
        </Link>
      </td>
      {/* Gutters: colour marks with a tooltip; coverage and duplications are also in the issue boxes and the summary. */}
      <td title={coverage?.text} aria-hidden>
        <i />
      </td>
      <td title={isDuplicated ? t("source.duplicatedBlock") : undefined} aria-hidden>
        <i />
      </td>
      <td>
        {pieces.map((piece, i) => (
          <SourcePiece key={i} piece={piece} />
        ))}
        {pieces.length === 0 && " "}
      </td>
    </tr>
  );
}
