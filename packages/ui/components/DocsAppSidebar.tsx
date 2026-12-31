"use client";

import { usePathname } from "next/navigation";
import type { DocsNav } from "@docs/types/docs-data.ts";
import { DocsSidebar } from "@docs/components/DocsSidebar.tsx";

/** The navigation of the documentation, with the page of the current /docs path marked. */
export function DocsAppSidebar({ nav }: { nav: DocsNav }) {
  const pathname = usePathname();
  const slug = pathname === "/docs" ? "index" : pathname.replace(/^\/docs\//, "");

  return <DocsSidebar nav={nav} current={slug} version={nav.version} />;
}
