/** The search fields: an icon and an input in a box, which phones leave out. */
export class SearchLooks {
  static readonly BOX = "relative w-full phone:hidden";
  static readonly ICON = "absolute top-1/2 left-2.5 size-3.5 transform-[translateY(-50%)] text-faint";
  static readonly INPUT =
    "h-9 w-full rounded-md border border-line bg-bg pr-11 pl-8 text-[13px] text-fg outline-none placeholder:text-faint focus:border-line-strong";
}
