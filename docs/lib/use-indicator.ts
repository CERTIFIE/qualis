import { useLayoutEffect, useRef, type RefObject } from "react";

/**
 * Moves an indicator onto the active element of a list: it slides to the new item instead of jumping. `selector`
 * finds the active element inside `list`, measured again when `key` changes; the indicator is placed before the
 * browser paints, and hidden while no element is active.
 */
export function useIndicator(list: RefObject<HTMLElement | null>, selector: string, key: unknown) {
  const indicator = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = list.current?.querySelector<HTMLElement>(selector);
    const ind = indicator.current;

    if (!ind) {
      return;
    }

    ind.hidden = !el;

    if (el) {
      ind.style.transform = `translateY(${el.offsetTop}px)`;
      ind.style.height = `${el.offsetHeight}px`;
    }
  }, [list, selector, key]);

  return indicator;
}
