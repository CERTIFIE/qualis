import { Layouts } from "@/lib/layouts/layouts";
import type { ProjectHeaderProps } from "./types/project-header-props";

/** The top of every page of a project, as the layout of the theme draws it. */
export async function ProjectHeader(props: ProjectHeaderProps) {
  const { ProjectHeader: Header } = await Layouts.current();

  return <Header {...props} />;
}
