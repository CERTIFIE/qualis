import Link from "next/link";
import type { ReactNode } from "react";

/** The part of a card that is its main link: everything but the bookmark, the trend and the foot. */
export function CardMain({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="block text-inherit focus-visible:rounded-card focus-visible:-outline-offset-2">
      {children}
    </Link>
  );
}
