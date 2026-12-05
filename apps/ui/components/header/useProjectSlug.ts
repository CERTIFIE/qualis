"use client";

import { usePathname } from "next/navigation";

/** Project slug of the current URL (/p/<slug>/…), if any. */
export function useProjectSlug(): string | null {
  const pathname = usePathname();
  const m = /^\/p\/([^/]+)/.exec(pathname);

  return m ? decodeURIComponent(m[1]!) : null;
}
