import { useEffect, type RefObject } from "react";

/** What is open, and the button that opened it. */
const OWN = 'dialog, [aria-expanded="true"]';

/** Closes the dialog open in an element with Escape, or when the reader presses or moves the focus outside it. */
export function useDismiss(
  element: RefObject<HTMLElement | null>,
  isOpen: boolean,
  close: (withEscape: boolean) => void,
): void {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    const onLeave = ({ target }: Event) => {
      const own = [...(element.current?.querySelectorAll(OWN) ?? [])];

      if (target instanceof Node && !own.some((part) => part.contains(target))) {
        close(false);
      }
    };
    const onKeyDown = ({ key }: globalThis.KeyboardEvent) => {
      if (key === "Escape") {
        close(true);
      }
    };

    document.addEventListener("pointerdown", onLeave);
    document.addEventListener("focusin", onLeave);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("pointerdown", onLeave);
      document.removeEventListener("focusin", onLeave);
      document.removeEventListener("keydown", onKeyDown);
    };
  });
}
