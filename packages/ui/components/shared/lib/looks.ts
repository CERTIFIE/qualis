/**
 * Looks that elements of different kinds share, as Tailwind classes: a link here, a button or a heading there. What only
 * one component draws is written in it.
 */
export class Looks {
  /** Small capitals in monospace; the size and the colour are given where it is used. */
  static readonly LABEL = "font-mono tracking-label uppercase";
  static readonly LINK = "text-fg underline decoration-line-strong underline-offset-4 hover:decoration-fg";
  private static readonly BUTTON_BASE = `control-text inline-flex items-center gap-1.5 border-[0.5px] bg-bg leading-[1.4] whitespace-nowrap hover:bg-soft hover:text-fg aria-disabled:cursor-not-allowed aria-disabled:opacity-40 [&_svg]:size-[13px]`;
  private static readonly BUTTON_BOX = "rounded-lg px-[13px] py-[7px]";
  /** A button, or a link that looks like one. */
  static readonly BUTTON = `${Looks.BUTTON_BASE} ${Looks.BUTTON_BOX} border-line-strong text-muted`;
  static readonly BUTTON_PRIMARY = `${Looks.BUTTON_BASE} ${Looks.BUTTON_BOX} border-fg text-fg`;
  static readonly BUTTON_SMALL = `${Looks.BUTTON_BASE} rounded-md border-line-strong px-2.5 py-[5px] text-[10.5px] text-muted`;
  /** A button that is only an icon, in a bar. */
  static readonly ICON_BUTTON =
    "grid size-9 flex-none place-items-center rounded-lg text-faint hover:bg-soft hover:text-fg phone:size-11 [&_svg]:size-[18px]";
  private static readonly CARD_FRAME = "min-w-0 rounded-card border bg-bg";
  /** The box of a card; its border is `border-line` unless the card says otherwise. */
  static readonly CARD_BOX = `${Looks.CARD_FRAME} overflow-hidden`;
  /** A card that scrolls by itself. */
  static readonly CARD_SCROLLING = `${Looks.CARD_FRAME} overflow-auto border-line`;
  static readonly CARD = `${Looks.CARD_BOX} border-line`;
  /** Clickable cards lift off the page on hover instead of changing colour. */
  static readonly LIFT_MOVE =
    "transition-[transform,box-shadow,border-color] duration-(--dur) ease-smooth motion-reduce:transition-none hover:border-line-strong hover:transform-[translateY(-3px)] motion-reduce:hover:transform-none";
  static readonly LIFT = `${Looks.LIFT_MOVE} hover:shadow-lift`;
  /** A piece of code in a text, for the element around it. */
  static readonly CODE_BOX =
    "[&_code]:rounded-sm [&_code]:border [&_code]:border-line [&_code]:bg-soft [&_code]:px-1 [&_code]:text-[0.86em]";
  static readonly CODE_INSIDE = `${Looks.CODE_BOX} [&_code]:text-fg`;
  /** Text with paragraphs, as the description of a rule. */
  static readonly PROSE = `text-[14px] leading-[1.7] text-muted [&_p]:mb-2.5 [&_p:last-child]:mb-0 ${Looks.CODE_INSIDE}`;
  /** The link of a row to the page of what it is about. */
  static readonly ROW_LINK = "text-fg hover:underline hover:decoration-line-strong hover:underline-offset-[3px]";
  /** The square that stands for a project or a solution on its card. */
  static readonly AVATAR = "grid size-9 flex-none place-items-center rounded-lg border";
  /** A switch: a `SwitchTrack` with its text. */
  static readonly TOGGLE =
    "group flex items-center gap-2.5 text-[13px] aria-disabled:pointer-events-none aria-disabled:opacity-50";
  /** A choice of a segmented control. */
  static readonly SEGMENT =
    "inline-flex flex-none items-center gap-1.5 rounded-(--choice-radius) border-r border-(--switch-line) px-3 py-[7px] control-text tracking-(--choice-tracking) whitespace-nowrap text-faint transition-[color] last:border-r-0 hover:text-fg aria-[current=true]:bg-choice aria-[current=true]:text-choice-ink aria-pressed:bg-choice aria-pressed:text-choice-ink aria-[current=true]:[&>span]:text-(--choice-count) aria-pressed:[&>span]:text-(--choice-count) group-data-placed/switch:bg-transparent";
}
