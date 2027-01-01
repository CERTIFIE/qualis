import type { Report } from "@qualis/schema";
import { ProjectLinks } from "@/lib/project-links";

export type ProjectTab = "overview" | "issues" | "code" | "rules" | "dependencies" | "environment";

/** The tabs under the header of a project. */
export class ProjectTabs {
  /** The tabs of an analysis with their counts; Dependencies and Environment only when they were analysed. */
  static of(
    project: string,
    report: Report,
    analysis: string | undefined,
  ): Array<{ tab: ProjectTab; href: string; count: number | null }> {
    const link = (page: string) => ProjectLinks.to(project, page, { a: analysis });
    const tabs: ReturnType<typeof ProjectTabs.of> = [
      { tab: "overview", href: link(""), count: null },
      { tab: "issues", href: link("issues"), count: report.issues.length },
      { tab: "code", href: link("code"), count: report.files.length },
      { tab: "rules", href: link("rules"), count: report.rules.length },
    ];

    if (report.dependencies) {
      const count = report.dependencies.vulnerabilities.filter((v) => !v.ignored).length;

      tabs.push({ tab: "dependencies", href: link("dependencies"), count });
    }

    if (report.environment) {
      tabs.push({ tab: "environment", href: link("environment"), count: report.environment.variables.length });
    }

    return tabs;
  }
}
