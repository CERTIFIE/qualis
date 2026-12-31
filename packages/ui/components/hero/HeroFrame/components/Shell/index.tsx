"use client";

import { usePathname } from "next/navigation";
import type { ShellProps } from "./types/shell-props";

/** The bar, the rail and the coloured band around a page; the start page has the whole window for itself. */
export function Shell({ bar, settings, rail, band, children }: ShellProps) {
  const pathname = usePathname();

  if (pathname === "/") {
    return (
      <main className="relative isolate min-h-dvh">
        <div className="absolute top-2.5 right-3 z-1">{settings}</div>
        {children}
      </main>
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b border-line bg-bg pr-3">
        {bar}
        {settings}
      </header>
      <div className="flex items-start">
        {rail}
        <main className="relative isolate min-h-[calc(100dvh-56px)] min-w-0 flex-1 pt-[30px] pb-10 phone:pt-5 phone:pb-24">
          {band}
          {children}
        </main>
      </div>
    </>
  );
}
