import { Suspense } from "react";
import { ParamInput } from "@/components/shared/ParamInput";
import type { IssuesView } from "@/lib/issues-view";
import { FacetSearch } from "../lib/facet-search";
import { Facet } from "./Facet";
import { FacetOption } from "./FacetOption";
import { MoreValues } from "./MoreValues";
import { useI18n } from "#i18n";

/** Files shown at most, besides the ones selected. */
const LIMIT = 6;

export function FileFacet({ view }: { view: IssuesView }) {
  const { t } = useI18n();
  const counts = view.counts("file");
  const { values, more } = view.values("file", LIMIT, "fq");

  return (
    <Facet view={view} facet="file" title={t("file.file")}>
      <Suspense>
        <ParamInput name="fq" placeholder={t("search.files")} className={FacetSearch.LOOK} />
      </Suspense>
      {values.map((path) => (
        <FacetOption key={path} view={view} facet="file" value={path} count={counts.get(path) ?? 0} title={path}>
          <span className="font-mono no-ligatures text-xs">{path.split("/").at(-1)}</span>
        </FacetOption>
      ))}
      <MoreValues count={more} />
    </Facet>
  );
}
