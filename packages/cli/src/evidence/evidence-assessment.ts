import type { DependencyReport, Report } from "@qualis/schema";
import type { EvidenceKind } from "./compliance-requirement.js";
import type { Evidence } from "./evidence.js";

/** What a report shows for each kind of requirement, in words that claim no more than the analysis did. */
export class EvidenceAssessment {
  private constructor(private readonly report: Report) {}

  static of(report: Report): Record<EvidenceKind, Evidence> {
    const assessment = new EvidenceAssessment(report);

    return {
      code: assessment.code(),
      testing: assessment.testing(),
      dependencies: assessment.dependencies(),
      suppliers: assessment.suppliers(),
      components: assessment.components(),
    };
  }

  /** How many package versions at least one source checked. */
  static checkedPackages({ dependencies: deps, measures }: Report): number {
    return deps && EvidenceAssessment.searched(deps).length > 0
      ? Math.max(0, deps.packages - (measures.overall.uncheckedDependencies ?? 0))
      : 0;
  }

  /** The advisory sources that find vulnerabilities; NVD only adds details to them. */
  private static searched(deps: DependencyReport): DependencyReport["sources"] {
    return deps.sources.filter((s) => s.id !== "nvd" && s.status !== "disabled");
  }

  private code(): Evidence {
    const { files, qualityGate, measures, rules } = this.report;
    const { issues, failedFiles = 0 } = measures.overall;

    if (files.length === 0) {
      return { status: "none", text: "No source file was analysed." };
    }

    const text =
      `${files.length} files, tests included, checked against ${rules.length} rules, ${this.securityRules()} of them on security. ` +
      `Open: ${issues.vulnerabilities} vulnerabilities, ${issues.securityHotspots} security hotspots to review, ` +
      `${issues.bugs} bugs. Quality gate ${qualityGate.status}.`;

    return failedFiles > 0
      ? { status: "partial", text: `${text} ${failedFiles} files could not be analysed.` }
      : { status: "evidence", text };
  }

  /** Always partial: Qualis reads the code, and neither runs the software nor attacks it. */
  private testing(): Evidence {
    const { files, measures } = this.report;
    const { tests, coverage } = measures.overall;

    if (files.length === 0 && !tests) {
      return { status: "none", text: "No source file was analysed and no test result was imported." };
    }

    const results = tests
      ? `Imported test results: ${tests.total} tests, ${tests.failed + tests.errors} failed`
      : "No test result was imported";
    const covered = typeof coverage?.coverage === "number" ? `, coverage ${coverage.coverage.toFixed(1)}%` : "";

    return {
      status: "partial",
      text: `Static analysis with ${this.securityRules()} security rules. ${results}${covered}. Dynamic and penetration tests are not part of this analysis.`,
    };
  }

  private dependencies(): Evidence {
    const deps = this.report.dependencies;

    if (!deps) {
      return { status: "none", text: "The dependency check was disabled." };
    }

    const { uncheckedDependencies } = this.report.measures.overall;
    const unchecked = uncheckedDependencies ?? 0;
    const searched = EvidenceAssessment.searched(deps);
    const checked = EvidenceAssessment.checkedPackages(this.report);
    const missing = EvidenceAssessment.notChecked(deps, unchecked);

    if (checked === 0) {
      return { status: "none", text: `No package version was checked for known vulnerabilities.${missing}` };
    }

    const open = deps.vulnerabilities.filter((v) => !v.ignored).length;
    const accepted = deps.vulnerabilities.length - open;
    const complete = missing === "" && searched.every((s) => s.status === "ok");
    const acceptedText = accepted > 0 ? `, ${accepted} accepted by the project with a reason` : "";
    const sources = searched.map((s) => s.name).join(" and ");

    return {
      status: complete ? "evidence" : "partial",
      text:
        `${checked} package versions checked against ${sources}: ${open} known vulnerabilities open` +
        `${acceptedText}.${missing}`,
    };
  }

  private suppliers(): Evidence {
    const { status, text } = this.dependencies();

    return status === "none"
      ? { status, text }
      : {
          status: "partial",
          text: `${text} The assessment of the suppliers themselves is not part of this analysis.`,
        };
  }

  private components(): Evidence {
    const deps = this.report.dependencies;
    const packages = (deps?.packages ?? 0) + (deps?.privatePackages ?? 0) + (deps?.excludedPackages ?? 0);

    if (!deps || packages === 0) {
      return { status: "none", text: "No dependency manifest was read." };
    }

    return {
      status: "partial",
      text: `${packages} packages counted in ${deps.manifests.length} manifests. This document holds no software bill of materials.`,
    };
  }

  private securityRules(): number {
    return this.report.rules.filter((r) => r.type === "vulnerability" || r.type === "security-hotspot").length;
  }

  /** The packages nobody checked, as sentences that start with a space; empty when there is none. */
  private static notChecked(deps: DependencyReport, unchecked: number): string {
    const parts = [
      { count: deps.privatePackages ?? 0, what: "from private registries, to be verified with their supplier" },
      { count: deps.excludedPackages ?? 0, what: "excluded by the configuration" },
      { count: unchecked, what: "that no source could check" },
    ];

    return parts
      .filter((p) => p.count > 0)
      .map((p) => ` Not checked: ${p.count} packages ${p.what}.`)
      .join("");
  }
}
