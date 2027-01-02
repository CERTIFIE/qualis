import Link from "next/link";
import { FavButton } from "@/components/favorites/FavButton";
import { StaleChip } from "@/components/projects/StaleChip";
import { Looks } from "@/components/shared/lib/looks";
import { RatingBadge } from "@/components/shared/RatingBadge";
import { TagChips } from "@/components/shared/TagChips";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { GateReasons } from "@/lib/gate-reasons";
import { ProjectLinks } from "@/lib/project-links";
import type { ProjectView } from "@/lib/projects/project-view";
import { useI18n } from "#i18n";

/** A project in the table, from its latest analysis. */
export function ProjectRow({ project }: { project: ProjectView }) {
  const i18n = useI18n();
  const { t, format } = i18n;
  const { key, name, folder, solution } = project;
  const [latest] = project.analyses;

  return (
    <tr className="not-last:border-b not-last:border-line">
      <td className="w-px pr-0">
        <FavButton kind="projects" id={key} name={name} inline />
      </td>
      <th
        scope="row"
        className="w-1/2 border-b-0 bg-transparent py-2.5 font-sans text-[14px] tracking-normal normal-case"
      >
        <Link href={ProjectLinks.to(key)} className={`${Looks.ROW_LINK} font-medium`}>
          {name}
        </Link>
        <span
          className="block max-w-[34ch] phone:max-w-[17ch] truncate font-mono text-[12px] text-faint"
          title={folder}
        >
          {solution && `${solution.name} · `}
          {folder}
        </span>
        {latest && latest.tags.length > 0 && (
          <span className="mt-1.5 flex flex-wrap gap-1">
            <TagChips tags={latest.tags} />
          </span>
        )}
      </th>
      <td>
        {latest ? <StatusBadge status={latest.gate} /> : <StatusBadge status="no-data" label={t("term.noAnalysis")} />}
        {latest?.gate === "failed" && (
          <span className="mt-1 block max-w-[26ch] text-[11.5px] whitespace-normal text-faint">
            {new GateReasons(i18n).line(latest.gateReasons)}
          </span>
        )}
      </td>
      <td>
        {latest && (
          <span className="inline-flex gap-1.5">
            <RatingBadge rating={latest.ratings.reliability} label={t("rating.reliability")} />
            <RatingBadge rating={latest.ratings.security} label={t("rating.security")} />
            <RatingBadge rating={latest.ratings.maintainability} label={t("rating.maintainability")} />
          </span>
        )}
      </td>
      <td className="text-right tabular-nums">{latest && format.integer(latest.issues)}</td>
      <td className="text-right tabular-nums">{latest && format.percent(latest.coverage)}</td>
      <td>
        {latest ? (
          <span className="flex items-center justify-between gap-3">
            <span title={latest.finishedAt}>{format.ago(latest.finishedAt)}</span>
            <StaleChip folder={folder} analysis={latest} />
          </span>
        ) : (
          t("projects.never")
        )}
      </td>
    </tr>
  );
}
