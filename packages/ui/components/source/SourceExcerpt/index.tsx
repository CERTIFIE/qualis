import { ClassNames } from "@/lib/class-names";
import { CodeLooks } from "../lib/code-looks";
import { SourceLines } from "../lib/source-lines";
import type { SourceExcerptProps } from "./types/source-excerpt-props";
import { SourceRow } from "../SourceRow";
import { useI18n } from "#i18n";

/** Lines shown before and after the ones asked for. */
const AROUND = 3;
/** The most lines shown. */
const MOST = 24;

/** Some lines of a file, with the same marks as its page. */
export function SourceExcerpt({ view, text, from, to }: SourceExcerptProps) {
  const i18n = useI18n();
  const first = Math.max(1, from - AROUND);
  const last = Math.min(to + AROUND, first + MOST - 1);

  return (
    <div
      data-slot="code"
      className={ClassNames.join(
        "rounded-lg border border-line py-1.5",
        CodeLooks.BASE,
        CodeLooks.COVERAGE,
        CodeLooks.DUPLICATIONS,
        CodeLooks.MARKS,
      )}
    >
      <table>
        <tbody>
          {SourceLines.of(text, view, i18n)
            .slice(first - 1, last)
            .map((line) => (
              <SourceRow key={line.number} line={line} href={view.lineLink(line.number)} isTarget={false} />
            ))}
        </tbody>
      </table>
    </div>
  );
}
