import { Looks } from "./looks";

/** A box with one number, and the parts of it. */
export class TileLooks {
  /** Its background and its gap are given where it is used. */
  static readonly BOX =
    "flex min-w-0 flex-col rounded-card border border-line px-4 py-3.5 text-left phone:gap-2 phone:p-3.5";
  static readonly TOP = "flex items-center gap-2 [&>svg]:size-[15px] [&>svg]:text-mark";
  static readonly LABEL = `${Looks.LABEL} text-[10.5px] text-faint`;
  static readonly VALUE =
    "truncate text-[26px] leading-[1.05] font-normal tracking-[-0.03em] tabular-nums phone:text-[20px] [&_small]:ml-0.5 [&_small]:text-[15px] [&_small]:tracking-normal [&_small]:text-faint";
}
