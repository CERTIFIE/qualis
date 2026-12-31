import { ClassNames } from "@/lib/class-names";

/**
 * The look of the source table. A file has thousands of cells and pieces of text, so its classes are on the frame
 * and reach them by their place in the row and by `data-*`: the page does not repeat them on every line.
 * Where two backgrounds meet on a line, the longer selector wins: an issue, then coverage, then duplications.
 */
export class CodeLooks {
  private static readonly TABLE = ClassNames.join(
    "overflow-x-auto bg-code",
    "[&_table]:w-full [&_table]:border-collapse [&_table]:font-mono [&_table]:text-[12.5px] [&_table]:leading-[20px]",
    "[&_td]:p-0 [&_td]:align-top",
  );
  private static readonly NUMBER = ClassNames.join(
    "[&_td:first-child]:w-[1%] [&_td:first-child]:min-w-12 [&_td:first-child]:bg-bg [&_td:first-child]:pr-2.5 [&_td:first-child]:pl-3",
    "[&_td:first-child]:text-right [&_td:first-child]:whitespace-nowrap [&_td:first-child]:text-code-number [&_td:first-child]:select-none",
    "[&_td:first-child_a]:hover:text-fg [&_td:first-child_a]:hover:underline",
    "[&_tr[data-new]>td:first-child]:bg-accent-soft [&_tr[data-new]>td:first-child]:text-accent [&_tr[data-new]>td:first-child]:shadow-[inset_2px_0_0_var(--accent)]",
  );
  private static readonly GUTTERS = ClassNames.join(
    "[&_td:nth-child(2)]:relative [&_td:nth-child(2)]:w-2.5 [&_td:nth-child(2)]:min-w-2.5 [&_td:nth-child(2)]:bg-bg [&_td:nth-child(2)]:px-0.5",
    "[&_td:nth-child(3)]:relative [&_td:nth-child(3)]:w-2.5 [&_td:nth-child(3)]:min-w-2.5 [&_td:nth-child(3)]:bg-bg [&_td:nth-child(3)]:px-0.5",
    "[&_td>i]:absolute [&_td>i]:inset-y-0 [&_td>i]:left-[3px] [&_td>i]:w-[3px]",
  );
  private static readonly TEXT = ClassNames.join(
    "[&_td:last-child]:border-l [&_td:last-child]:border-line [&_td:last-child]:pr-4 [&_td:last-child]:pl-3 [&_td:last-child]:whitespace-pre [&_td:last-child]:text-code-text",
    "[&_tr[data-marked]>td:last-child]:bg-code-issue",
    "[&_tr[data-target]>td:first-child]:bg-accent/8! [&_tr[data-target]>td:last-child]:bg-accent/8!",
  );
  private static readonly TOKENS = ClassNames.join(
    "[&_[data-token=k]]:text-code-keyword [&_[data-token=s]]:text-good [&_[data-token=c]]:text-code-comment [&_[data-token=c]]:italic",
    "[&_[data-token=n]]:text-code-literal [&_[data-token=t]]:text-code-type [&_[data-token=f]]:text-code-function",
  );
  /** The rows of the issues, between the lines. */
  private static readonly ISSUES = ClassNames.join(
    "[&_tr[data-issue]>td:last-child]:bg-code [&_tr[data-issue]>td:last-child]:pt-1.5 [&_tr[data-issue]>td:last-child]:pb-2.5",
    "[&_tr[data-issue]>td:last-child]:font-sans [&_tr[data-issue]>td:last-child]:whitespace-normal",
  );

  /** What does not depend on the marks shown. */
  static readonly BASE = ClassNames.join(
    CodeLooks.TABLE,
    CodeLooks.NUMBER,
    CodeLooks.GUTTERS,
    CodeLooks.TEXT,
    CodeLooks.TOKENS,
    CodeLooks.ISSUES,
  );
  static readonly COVERAGE = ClassNames.join(
    "[&_tr[data-coverage=ok]>td:nth-child(2)>i]:bg-cov-ok [&_tr[data-coverage=no]>td:nth-child(2)>i]:bg-cov-no",
    "[&_tr[data-coverage=part]>td:nth-child(2)>i]:bg-[repeating-linear-gradient(180deg,var(--cov-part)_0_4px,transparent_4px_6px)]",
    "[&_tbody_tr[data-coverage=no]>td:last-child]:bg-(--cov-no-bg) [&_tbody_tr[data-coverage=part]>td:last-child]:bg-(--cov-part-bg)",
  );
  static readonly DUPLICATIONS = ClassNames.join(
    "[&_tr[data-duplicated]>td:nth-child(3)>i]:bg-dup",
    "[&_table_tbody_tr[data-duplicated]>td:last-child]:bg-dup/7",
  );
  /** The text of an issue, underlined in the colour of its kind. */
  static readonly MARKS = ClassNames.join(
    "[&_[data-mark]]:underline [&_[data-mark]]:decoration-wavy [&_[data-mark]]:decoration-1 [&_[data-mark]]:underline-offset-4 [&_[data-mark]]:[text-decoration-skip-ink:none]",
    "[&_[data-mark=error]]:decoration-danger [&_[data-mark=hot]]:decoration-warning [&_[data-mark=smell]]:decoration-dup",
  );
  static readonly NO_ISSUES = "[&_tr[data-issue]]:hidden";
}
