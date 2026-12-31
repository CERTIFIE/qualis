import { useLayoutEffect, useState, type RefObject } from "react";

const CHOICE = ':scope > [aria-current="true"], :scope > [aria-pressed="true"]';
const MARKS = ["aria-current", "aria-pressed"];

/** Where the choice made is in its switch; null until it is measured, and without a choice. */
export function useChoicePlace(frame: RefObject<HTMLElement | null>): { left: number; width: number } | null {
  const [place, setPlace] = useState<{ left: number; width: number } | null>(null);

  // The choice can be any of the children, and their widths change with their counts.
  useLayoutEffect(() => {
    const { current: element } = frame;

    if (!element) {
      return undefined;
    }

    const measure = () => {
      const choice = element.querySelector<HTMLElement>(CHOICE);

      setPlace(choice?.offsetWidth ? { left: choice.offsetLeft, width: choice.offsetWidth } : null);
    };
    const marks = new MutationObserver(measure);
    // It also measures once when it starts, before the first paint.
    const sizes = new ResizeObserver(measure);

    marks.observe(element, { subtree: true, childList: true, characterData: true, attributeFilter: MARKS });
    sizes.observe(element);

    return () => {
      marks.disconnect();
      sizes.disconnect();
    };
  }, [frame]);

  return place;
}
