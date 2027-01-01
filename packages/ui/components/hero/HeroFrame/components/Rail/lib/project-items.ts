import { Bug, Code, Gauge, Package, ScrollText, ShieldCheck, Variable } from "@/lib/icons";
import { ProjectLinks } from "@/lib/project-links";
import type { RailItem } from "../types/rail-item";
import type { RailProject } from "../types/rail-project";
import type { I18n } from "@/lib/i18n/i18n";

/** The pages of a project, for the rail. */
export class ProjectItems {
  /** `page` is the part of the address after the project; `analysis` is the one chosen, when it is not the latest. */
  static of(project: RailProject, page: string, analysis: string | null, { t }: I18n): RailItem[] {
    const { key, issues, hasDependencies, hasEnvironment, evidence } = project;
    const item = (icon: RailItem["icon"], label: string, to: string, pages: string[]): RailItem => ({
      icon,
      label,
      href: ProjectLinks.to(key, to, { a: analysis }),
      isCurrent: pages.includes(page),
    });

    return [
      item(Gauge, t("page.overview"), "", [""]),
      { ...item(Bug, t("page.issues"), "issues", ["issues"]), count: analysis ? null : issues },
      item(Code, t("page.code"), "code", ["code", "file"]),
      item(ScrollText, t("page.rules"), "rules", ["rules"]),
      ...(hasDependencies ? [item(Package, t("page.dependencies"), "dependencies", ["dependencies"])] : []),
      ...(hasEnvironment ? [item(Variable, t("page.environment"), "environment", ["environment"])] : []),
      ...(evidence > 0
        ? [{ ...item(ShieldCheck, t("page.evidence"), "evidence", ["evidence"]), count: evidence }]
        : []),
    ];
  }
}
