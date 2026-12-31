import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { CardHeader } from "@/components/shared/CardHeader";
import { NoVulnerabilities } from "./components/NoVulnerabilities";
import type { VulnerabilitiesCardProps } from "./types/vulnerabilities-card-props";
import { VulnerabilityTable } from "./components/VulnerabilityTable";
import { useI18n } from "#i18n";
import { Rich } from "@/components/shared/Rich";

/** The known vulnerabilities, the accepted ones last. */
export function VulnerabilitiesCard({ dependencies, path, allHref }: VulnerabilitiesCardProps) {
  const { t } = useI18n();
  const vulnerabilities = dependencies.vulnerabilities.filter((v) => !path || v.locations.some((l) => l.path === path));
  const open = vulnerabilities.filter((v) => !v.ignored);
  const accepted = vulnerabilities.filter((v) => v.ignored);

  return (
    <Card className="mt-3.5">
      <CardHeader
        title={t("dependencies.known", { count: open.length })}
        subtitle={
          path ? (
            <Rich
              message="dependencies.inFile"
              params={{ path }}
              tags={{
                file: (text) => <span className="font-mono no-ligatures">{text}</span>,
                link: (text) => <Link href={allHref}>{text}</Link>,
              }}
            />
          ) : (
            t("dependencies.merged")
          )
        }
      />
      {vulnerabilities.length ? (
        <VulnerabilityTable vulnerabilities={[...open, ...accepted]} />
      ) : (
        <NoVulnerabilities dependencies={dependencies} />
      )}
    </Card>
  );
}
