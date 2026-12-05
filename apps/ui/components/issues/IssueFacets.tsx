import { Suspense } from "react";
import { ParamInput } from "@/components/common/ParamInput";
import { TypeIcon } from "@/components/common/TypeIcon";
import { SEVERITY_ICON } from "@/components/ui";
import type { IssuesView } from "@/lib/issues-view";
import { ISSUE_TYPES, SEVERITIES, SEVERITY_LABEL, TYPE_LABEL } from "@/lib/vocab";
import { FacetClear } from "./FacetClear";
import { FacetOption } from "./FacetOption";
import { NewCodeToggle } from "./NewCodeToggle";

/** Filters of the issues page: new code, type, severity, rule, directory and file. */
export function IssueFacets({ view }: { view: IssuesView }) {
  const { counts, rules, files, ruleName } = view;

  return (
    <aside className="facets" id="facets" aria-label="Filters">
      <div className="facet">
        <NewCodeToggle view={view} />
      </div>
      <div className="facet">
        <h3>
          Type <FacetClear view={view} facet="type" />
        </h3>
        {ISSUE_TYPES.map((t) => (
          <FacetOption
            key={t}
            view={view}
            facet="type"
            value={t}
            label={
              <>
                <TypeIcon type={t} />
                {TYPE_LABEL[t].label}
              </>
            }
          />
        ))}
      </div>
      <div className="facet">
        <h3>
          Severity <FacetClear view={view} facet="severity" />
        </h3>
        {SEVERITIES.map((s) => {
          const Icon = SEVERITY_ICON[s];

          return (
            <FacetOption
              key={s}
              view={view}
              facet="severity"
              value={s}
              label={
                <>
                  <Icon aria-hidden strokeWidth={1.75} className={`sev-${s}`} />
                  {SEVERITY_LABEL[s]}
                </>
              }
            />
          );
        })}
      </div>
      <div className="facet">
        <h3>
          Rule <FacetClear view={view} facet="rule" />
        </h3>
        <Suspense>
          <ParamInput name="rq" placeholder="Search rules" className="fsearch" />
        </Suspense>
        {rules.keys.map((r) => (
          <FacetOption key={r} view={view} facet="rule" value={r} label={<span className="mono text-xs">{r}</span>} title={ruleName.get(r)} />
        ))}
        {rules.more > 0 && <div className="py-1 text-xs text-faint">+{rules.more} more, search to narrow</div>}
      </div>
      <div className="facet">
        <h3>
          Directory <FacetClear view={view} facet="dir" />
        </h3>
        {[...counts.dir.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([d]) => (
            <FacetOption key={d} view={view} facet="dir" value={d} label={<span className="mono text-xs">{d}/</span>} />
          ))}
      </div>
      <div className="facet">
        <h3>
          File <FacetClear view={view} facet="file" />
        </h3>
        <Suspense>
          <ParamInput name="fq" placeholder="Search files" className="fsearch" />
        </Suspense>
        {files.keys.map((p) => (
          <FacetOption key={p} view={view} facet="file" value={p} label={<span className="mono text-xs">{p.split("/").pop()}</span>} title={p} />
        ))}
        {files.more > 0 && <div className="py-1 text-xs text-faint">+{files.more} more, search to narrow</div>}
      </div>
    </aside>
  );
}
