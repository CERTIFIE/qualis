import { IssueColors } from "@/components/shared/lib/issue-colors";
import { IssueIcons } from "@/components/shared/lib/issue-icons";
import type { IssuesView } from "@/lib/issues-view";
import { Vocabulary } from "@/lib/vocabulary";
import { Facet } from "./Facet";
import { FacetOption } from "./FacetOption";
import { useI18n } from "#i18n";

export function SeverityFacet({ view }: { view: IssuesView }) {
  const { t } = useI18n();
  const counts = view.counts("severity");

  return (
    <Facet view={view} facet="severity" title={t("term.severity")}>
      {Vocabulary.SEVERITIES.map((severity) => {
        const Icon = IssueIcons.SEVERITY[severity];

        return (
          <FacetOption key={severity} view={view} facet="severity" value={severity} count={counts.get(severity) ?? 0}>
            <Icon aria-hidden strokeWidth={1.75} className={IssueColors.SEVERITY[severity]} />
            {t(`severity.${severity}`)}
          </FacetOption>
        );
      })}
    </Facet>
  );
}
