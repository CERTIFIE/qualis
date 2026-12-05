import Link from "next/link";
import type { ActiveRule } from "@qualis/schema";
import { ArrowLeftRight } from "@/components/icons";
import { CardHeader } from "@/components/common/CardHeader";

/** Rules this rule supersedes and rules that supersede it. */
export function RuleSupersession({ rule, supersededBy, ruleHref }: { rule: ActiveRule; supersededBy: string[]; ruleHref: (id: string) => string }) {

  if (!((rule.supersedes?.length || supersededBy.length > 0))) {
    return null;
  }

  return (
    <div className="card">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-1.5">
            <ArrowLeftRight aria-hidden className="size-3.5" strokeWidth={1.75} /> Supersession
          </span>
        }
      />
      <div className="card-bd grid gap-2.5 text-[13px]">
        {rule.supersedes?.length ? (
          <div>
            <div className="mb-1 text-xs text-faint">Supersedes · these rules do not run while this one is enabled</div>
            {rule.supersedes.map((s) => (
              <Link key={s} className="link mono block text-[12.5px]" href={ruleHref(s)}>
                {s}
              </Link>
            ))}
          </div>
        ) : null}
        {supersededBy.length > 0 && (
          <div>
            <div className="mb-1 text-xs text-faint">Superseded by</div>
            {supersededBy.map((s) => (
              <Link key={s} className="link mono block text-[12.5px]" href={ruleHref(s)}>
                {s}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
