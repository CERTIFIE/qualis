import Link from "next/link";
import type { EnvironmentReference } from "@qualis/schema";
import { Looks } from "@/components/shared/lib/looks";
import { ProjectLinks } from "@/lib/project-links";
import type { LoadedProject } from "@/types/loaded-project";

/** A place that reads a variable: a link when the file has a page, which a `.env.example` has not. */
export function PlaceLink({ place, loaded }: { place: EnvironmentReference; loaded: LoadedProject }) {
  const { project, report, analysisParam } = loaded;
  const { path, line } = place;
  const text = `${path}:${line}`;

  return report.files.some((file) => file.path === path) ? (
    <Link className={Looks.ROW_LINK} href={ProjectLinks.to(project.key, "file", { a: analysisParam, path, line })}>
      {text}
    </Link>
  ) : (
    <span>{text}</span>
  );
}
