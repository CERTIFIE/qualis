import Link from "next/link";
import { Card } from "@/components/shared/Card";
import { CardBody } from "@/components/shared/CardBody";
import { GateSummaryBadge } from "@/components/projects/GateSummaryBadge";
import { CardHeader } from "@/components/shared/CardHeader";
import { StatusBadge } from "@/components/shared/StatusBadge";
import type { GateSummary } from "@/types/gate-summary";
import { ProjectLinks } from "@/lib/project-links";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";

const STATUSES = ["failed", "passed", "no-data"] as const;

const statusOf = (project: ProjectView) => project.analyses[0]?.gate ?? "no-data";

/** The quality gate of each project: the failed first, the ones without an analysis last. */
export function SolutionGates({ projects, gate }: { projects: ProjectView[]; gate: GateSummary }) {
  const { t } = useI18n();

  return (
    <Card>
      <CardHeader
        title={t("solution.gates")}
        docs={{ href: "/docs/quality-gate", label: t("help.gate") }}
        subtitle={t("solution.gatesSubtitle")}
        action={<GateSummaryBadge gate={gate} />}
      />
      <CardBody className="py-1">
        {STATUSES.flatMap((status) => projects.filter((p) => statusOf(p) === status)).map((project) => (
          <div
            key={project.key}
            className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 border-b border-line py-[9px] text-[13.5px] last:border-b-0"
          >
            <Link href={ProjectLinks.to(project.key)} className="min-w-0 truncate hover:underline">
              {project.name}
            </Link>
            <span className="font-mono no-ligatures text-[11.5px] text-faint">{project.analyses[0]?.branch}</span>
            {project.analyses[0] ? (
              <StatusBadge status={project.analyses[0].gate} />
            ) : (
              <StatusBadge status="no-data" label={t("term.noAnalysis")} />
            )}
          </div>
        ))}
      </CardBody>
    </Card>
  );
}
