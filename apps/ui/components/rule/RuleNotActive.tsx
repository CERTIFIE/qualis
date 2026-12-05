import Link from "next/link";
import { BookOpen } from "@/components/icons";
import { Empty } from "@/components/common/Empty";

/** Message for a rule that did not run in this analysis, with the rules that supersede it. */
export function RuleNotActive({ id, supersededBy, ruleHref }: { id: string; supersededBy: string[]; ruleHref: (id: string) => string }) {

  return (
    <div className="card">
      <Empty icon={BookOpen} title="Rule not active in this analysis">
        <code>{id}</code> did not run in this analysis: it may be disabled, or superseded by a rule of another plugin.
        {supersededBy.length > 0 && (
          <>
            {" "}
            It is superseded by{" "}
            {supersededBy.map((s, i) => (
              <span key={s}>
                {i > 0 && ", "}
                <Link className="link" href={ruleHref(s)}>
                  {s}
                </Link>
              </span>
            ))}
            .
          </>
        )}
      </Empty>
    </div>
  );
}
