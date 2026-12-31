import { Suspense } from "react";
import { ParamInput } from "@/components/shared/ParamInput";
import type { IssuesView } from "@/lib/issues-view";
import { FacetSearch } from "../lib/facet-search";
import { Facet } from "./Facet";
import { FacetOption } from "./FacetOption";
import { MoreValues } from "./MoreValues";
import { useI18n } from "#i18n";

/** Rules shown at most, besides the ones selected. */
const LIMIT = 8;

export function RuleFacet({ view }: { view: IssuesView }) {
  const { t } = useI18n();
  const counts = view.counts("rule");
  const { values, more } = view.values("rule", LIMIT, "rq");

  return (
    <Facet view={view} facet="rule" title={t("term.rule")}>
      <Suspense>
        <ParamInput name="rq" placeholder={t("search.rules")} className={FacetSearch.LOOK} />
      </Suspense>
      {values.map((rule) => (
        <FacetOption
          key={rule}
          view={view}
          facet="rule"
          value={rule}
          count={counts.get(rule) ?? 0}
          title={view.ruleName(rule)}
        >
          <span className="font-mono no-ligatures text-xs">{rule}</span>
        </FacetOption>
      ))}
      <MoreValues count={more} />
    </Facet>
  );
}
