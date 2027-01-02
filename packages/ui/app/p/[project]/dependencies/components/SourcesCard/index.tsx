import type { DependencyReport, Report } from "@qualis/schema";
import { InOrder } from "@docs/components/InOrder.tsx";
import { Facts } from "@/components/shared/Facts";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { TriangleAlert } from "@/lib/icons";
import { CardHeader } from "@/components/shared/CardHeader";
import { Advisories } from "@/lib/advisories";
import { SourceRow } from "./components/SourceRow";
import { useI18n } from "#i18n";

/** Where the advisories come from, the manifests read, and what went wrong. */
export function SourcesCard({ dependencies, report }: { dependencies: DependencyReport; report: Report }) {
  const { t } = useI18n();
  const { packages, manifests, sources } = dependencies;
  const notes = report.diagnostics.filter((d) => d.source === "dependencies" && d.level !== "info");

  return (
    <Card>
      <CardHeader
        title={t("dependencies.sources")}
        subtitle={t("dependencies.read", {
          packages: t("dependencies.packages", { count: packages }),
          manifests: t("dependencies.manifestCount", { count: manifests.length }),
        })}
      />
      <CardBody>
        <Facts>
          {sources.map((source) => (
            <SourceRow key={source.id} source={source} />
          ))}
          <div>
            <dt>{t("dependencies.manifests")}</dt>
            <dd className="font-mono no-ligatures text-xs">
              {manifests.length
                ? manifests.map((m) => `${m.path} (${m.packages})`).join(" · ")
                : t("dependencies.noManifests")}
            </dd>
          </div>
        </Facts>
        {(notes.length > 0 || sources.some(Advisories.isIncomplete)) && (
          <ul className="mt-3 list-disc pl-[18px] text-xs text-muted">
            <InOrder of={notes}>
              {(note) => (
                <li className="mb-1">
                  <TriangleAlert aria-hidden className="inline size-3 text-warning" /> {note.message}
                </li>
              )}
            </InOrder>
          </ul>
        )}
      </CardBody>
    </Card>
  );
}
