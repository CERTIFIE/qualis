import type { IssuesView } from "@/lib/issues-view";
import { Facet } from "./Facet";
import { FacetOption } from "./FacetOption";
import { useI18n } from "#i18n";

export function DirectoryFacet({ view }: { view: IssuesView }) {
  const { t } = useI18n();
  const counts = view.counts("dir");

  return (
    <Facet view={view} facet="dir" title={t("issues.directory")}>
      {view.directories().map((dir) => (
        <FacetOption key={dir} view={view} facet="dir" value={dir} count={counts.get(dir) ?? 0}>
          <span className="font-mono no-ligatures text-xs">{dir}/</span>
        </FacetOption>
      ))}
    </Facet>
  );
}
