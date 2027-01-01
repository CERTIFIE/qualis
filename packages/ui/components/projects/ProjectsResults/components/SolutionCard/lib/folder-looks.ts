/** What the sheets of a solution share, as Tailwind classes. */
export class FolderLooks {
  /** The card in front of the sheets. */
  static readonly CARD = "flex-1 rounded-t-[5px] border-line-strong shadow-[0_-5px_12px_-7px_rgb(11_11_11/0.19)]";
  /**
   * The sheet of a project: it lifts under the pointer, and stays lifted while its project is shown. The button is only
   * the part that shows; the paper under it goes on behind what is in front.
   */
  static readonly SHEET =
    "relative isolate flex h-7 min-w-0 flex-1 basis-0 items-center px-3 text-left text-[12px] whitespace-nowrap text-muted transition-[transform,color] duration-(--dur) ease-smooth before:absolute before:inset-x-0 before:top-0 before:-z-1 before:h-[84px] before:rounded-t-[7px] before:border before:border-line-strong before:bg-bg hover:transform-[translateY(-5px)] hover:text-fg focus-visible:-outline-offset-4 aria-selected:transform-[translateY(-5px)] aria-selected:font-medium aria-selected:text-fg aria-selected:before:shadow-[inset_0_2px_var(--accent)] motion-reduce:transition-none phone:h-9 phone:px-2.5";
}
