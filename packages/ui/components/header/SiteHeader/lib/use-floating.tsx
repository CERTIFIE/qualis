import { useEffect, useState } from "react";

/** Whether the header floats: on past 24px, off above 8px, so that it does not flicker around one threshold. */
export function useFloating(): boolean {
  const [floating, setFloating] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setFloating((on) => window.scrollY > (on ? 8 : 24));
    };
    const onScroll = () => {
      if (!frame) {
        frame = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return floating;
}
