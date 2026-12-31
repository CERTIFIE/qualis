import type { DependencyReport, DependencySourceStatus } from "@qualis/schema";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";

/** The check of the dependencies in the summary of a report: what was found, by which sources, and what failed. */
export class DependenciesSection {
  private static readonly SOURCE = { osv: "OSV", github: "GitHub", nvd: "NVD" };

  static lines(deps: DependencyReport | undefined): string[] {
    if (!deps) {
      return [];
    }

    const packages = Style.dim(`  ${deps.packages} packages; `);
    const sources = deps.sources.map((s) => DependenciesSection.source(s)).join(" ");
    const incomplete = deps.sources.filter((s) => s.status === "partial" || s.status === "failed");

    return [
      `  Dependencies    ${DependenciesSection.found(deps)}${packages}${sources}`,
      ...incomplete.map((s) => DependenciesSection.unchecked(s)),
    ];
  }

  private static found(deps: DependencyReport): string {
    // NVD only adds details to what the other sources find.
    const searched = deps.sources.filter((s) => s.id !== "nvd" && s.status !== "disabled");

    if (deps.packages > 0 && searched.every((s) => s.status === "failed")) {
      return Style.red("not checked: no advisory source answered");
    }

    const incomplete = searched.some((s) => s.status !== "ok");
    const open = deps.vulnerabilities.filter((v) => !v.ignored);

    if (open.length > 0) {
      const packages = new Set(open.map((v) => `${v.package}@${v.version}`)).size;
      const found = Style.red(`${open.length} known vulnerabilities in ${packages} package(s)`);

      return incomplete ? found + Style.yellow(" (incomplete)") : found;
    }

    return incomplete
      ? Style.yellow("no known vulnerabilities in what could be checked")
      : Style.green("no known vulnerabilities");
  }

  private static source(s: DependencySourceStatus): string {
    const mark = s.total === 0 ? Style.dim("–") : DependenciesSection.mark(s.status);

    return `${DependenciesSection.SOURCE[s.id]} ${mark}`;
  }

  private static mark(status: DependencySourceStatus["status"]): string {
    switch (status) {
      case "ok":
        return Style.green("✓");
      case "disabled":
        return Style.dim("–");
      case "partial":
        return Style.yellow("!");
      default:
        return Style.red("✗");
    }
  }

  private static unchecked(s: DependencySourceStatus): string {
    const checked = s.status === "failed" ? "nothing checked" : `${s.checked}/${s.total} checked`;
    const why = s.message ? ` – ${SafeText.line(s.message)}` : "";

    return Style.yellow(`    ${SafeText.line(s.name)}: ${checked}${why}`);
  }
}
