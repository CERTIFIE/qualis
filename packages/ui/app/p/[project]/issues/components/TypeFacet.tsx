import { TypeIcon } from "@/components/shared/TypeIcon";
import type { IssuesView } from "@/lib/issues-view";
import { Vocabulary } from "@/lib/vocabulary";
import { Facet } from "./Facet";
import { FacetOption } from "./FacetOption";
import { useI18n } from "#i18n";

export function TypeFacet({ view }: { view: IssuesView }) {
  const { t } = useI18n();
  const counts = view.counts("type");

  return (
    <Facet view={view} facet="type" title={t("term.type")}>
      {Vocabulary.ISSUE_TYPES.map((type) => (
        <FacetOption key={type} view={view} facet="type" value={type} count={counts.get(type) ?? 0}>
          <TypeIcon type={type} />
          {t(`type.${type}.label`)}
        </FacetOption>
      ))}
    </Facet>
  );
}
