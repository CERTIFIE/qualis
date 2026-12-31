/** The drawn part of a switch; it shows the `aria-checked` of the element with the look `Looks.TOGGLE` around it. */
export function SwitchTrack() {
  return (
    <span className="relative h-4 w-[30px] flex-none rounded-full bg-line-strong group-aria-checked:bg-fg after:absolute after:top-0.5 after:left-0.5 after:size-3 after:rounded-full after:bg-bg group-aria-checked:after:transform-[translateX(14px)]" />
  );
}
