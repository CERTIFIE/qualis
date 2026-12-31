/** The bars of 8 px under the number of a tile, and what is written under them. */
export class MeterLooks {
  static readonly BOX = "mt-3";
  static readonly TRACK = "relative h-2 rounded-sm bg-line";
  static readonly FILL = "absolute inset-y-0 left-0 rounded-sm bg-accent";
  /** The tick of a value on the bar; its colour is given where it is used. */
  static readonly MARK =
    "absolute -inset-y-[3px] w-[3px] transform-[translateX(-50%)] rounded-xs shadow-[0_0_0_1.5px_var(--bg)]";
  static readonly ENDS =
    "mt-1.5 flex justify-between gap-2.5 font-mono text-[11px] whitespace-nowrap text-faint [&>span]:min-w-0 [&>span]:truncate [&>span:first-child]:flex-[1_1_auto] [&>span:last-child]:flex-none";
}
