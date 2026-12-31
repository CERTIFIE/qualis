import type { Diagnostic } from "@qualis/schema";
import Link from "next/link";
import { TriangleAlert } from "@/lib/icons";
import { Note } from "@/components/shared/Note";
import { Rich } from "@/components/shared/Rich";

/**
 * Warnings about the repository itself (links leaving it, its own code not run, a plugin copy ignored): shown first,
 * so that nobody misses them.
 */
export function SecurityWarnings({ diagnostics }: { diagnostics: Diagnostic[] }) {
  const warnings = diagnostics.filter((d) => d.source === "security");

  if (!warnings.length) {
    return null;
  }

  return (
    <div className="mt-3.5 mb-4" role="alert">
      <Note warn icon={TriangleAlert}>
        <Rich
          message="overview.securityWarnings"
          params={{ count: warnings.length }}
          tags={{
            link: (text) => (
              <Link href="/docs/security" className="text-xs">
                {text}
              </Link>
            ),
          }}
        />
        <ul className="mt-1 list-disc pl-[18px] text-xs">
          {warnings.map((d, i) => (
            <li key={`${i} ${d.message}`} className="mb-1">
              {d.path && <code>{d.path}</code>} {d.message}
            </li>
          ))}
        </ul>
      </Note>
    </div>
  );
}
