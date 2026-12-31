"use client";

import { useEffect, useRef } from "react";

/** Scrolls to the start of its parent when it is out of sight: on a phone the details take the place of a long list. */
export function BringIntoView() {
  const mark = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const parent = mark.current?.parentElement;
    const top = parent?.getBoundingClientRect().top ?? 0;

    parent?.scrollTo({ top: 0 });

    if (top < 0 || top > innerHeight - 160) {
      parent?.scrollIntoView({ block: "start" });
    }
  }, []);

  return <span ref={mark} hidden />;
}
