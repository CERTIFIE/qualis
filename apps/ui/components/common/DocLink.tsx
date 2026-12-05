import Link from "next/link";

/** A "?" next to a concept: opens its page of the documentation (/docs). */
export function DocLink({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} className="doc-q" aria-label={label} title={label}>
      ?
    </Link>
  );
}
