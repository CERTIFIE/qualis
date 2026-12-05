"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * The page header: a full-width bar at the top of the page, a floating glass pill once the page scrolls (globals.css
 * animates the change). Hysteresis (on past 24px, off above 8px) keeps it from flickering around the threshold.
 */
export function SiteHeader({ children }: { children: ReactNode }) {
  const [floating, setFloating] = useState(false);

  useEffect(() => {
    let on = false;
    let frame = 0;
    const update = () => {
      frame = 0;
      const next = on ? window.scrollY > 8 : window.scrollY > 24;

      if (next !== on) {
        on = next;
        setFloating(next);
      }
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

      if (frame) {
        cancelAnimationFrame(frame);
      }
    };
  }, []);

  return (
    <header className="hdr" data-floating={floating || undefined}>
      {children}
    </header>
  );
}
