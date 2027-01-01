import type { EnvironmentReference } from "@qualis/schema";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { CardHeader } from "@/components/shared/CardHeader";
import type { LoadedProject } from "@/types/loaded-project";
import { PlaceLink } from "./PlaceLink";
import { useI18n } from "#i18n";

/** The places whose variables the list cannot name. */
export function UnnamedReadsCard({ reads, loaded }: { reads: EnvironmentReference[]; loaded: LoadedProject }) {
  const { t } = useI18n();

  return (
    <Card className="mt-3.5">
      <CardHeader title={t("environment.unnamed")} subtitle={t("environment.unnamedHelp")} />
      <CardBody>
        <ul className="grid gap-1.5 font-mono no-ligatures text-xs text-muted">
          {reads.map((read) => (
            <li key={`${read.path}:${read.line}`} className="wrap-anywhere">
              <PlaceLink place={read} loaded={loaded} />
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}
