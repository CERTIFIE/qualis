import Link from "next/link";
import { Folders } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import { useI18n } from "#i18n";

/** The solution of a project whose card is shown on its own. */
export function InSolution({ solution }: { solution: { id: string; name: string } }) {
  const { t } = useI18n();

  return (
    <Link
      className="inline-flex items-center gap-[5px] rounded-sm border border-accent/30 bg-accent-soft px-[7px] py-px text-[11.5px] text-accent hover:underline hover:underline-offset-2"
      href={ProjectLinks.toSolution(solution.id)}
      title={t("projects.openSolution")}
    >
      <Folders className="size-3" aria-hidden />
      {t("projects.inSolution", { name: solution.name })}
    </Link>
  );
}
