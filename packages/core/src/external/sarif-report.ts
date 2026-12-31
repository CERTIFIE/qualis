import type { ExternalImport } from "./external-import.js";
import type { ExternalReportInput } from "./external-report-input.js";
import { ExternalRules } from "./external-rules.js";
import type { JsonNode } from "./json-node.js";
import { ReportLocations } from "./report-locations.js";
import { SarifV1 } from "./sarif-v1.js";

/** What a run of a report gives its results: the tool, its rules and the bases of its URIs. */
type Run = {
  node: JsonNode;
  tool: string;
  components: JsonNode[];
  rulesById: Map<string, JsonNode>;
  bases: Map<string, string>;
};

/** A SARIF report (2.1.0, and 1.0 through SarifV1): the results of its runs that are open problems. */
export class SarifReport {
  private static readonly OPEN_KINDS = new Set(["fail", "review", "open"]);

  private constructor(
    private readonly input: ExternalReportInput,
    private readonly locations: ReportLocations,
    private readonly out: ExternalImport,
  ) {}

  /** Adds the issues of a report to `out`. */
  static read(report: JsonNode, input: ExternalReportInput, locations: ReportLocations, out: ExternalImport): void {
    const reader = new SarifReport(input, locations, out);
    const v1 = SarifV1.is(report);

    for (const run of report.get("runs").items()) {
      reader.readRun(v1 ? SarifV1.run(run) : run);
    }
  }

  private readRun(node: JsonNode): void {
    const driver = node.get("tool").get("driver");
    const tool = driver.get("name").string() ?? "SARIF";

    if (this.input.compilerOnly && !ExternalRules.isCompiler(tool)) {
      return;
    }

    const components = [driver, ...node.get("tool").get("extensions").items()];
    const rulesById = new Map<string, JsonNode>();

    for (const rule of components.flatMap((c) => c.get("rules").items())) {
      const id = rule.get("id").string();

      if (id && !rulesById.has(id)) {
        rulesById.set(id, rule);
      }
    }

    const bases = new Map(
      node
        .get("originalUriBaseIds")
        .entries()
        .flatMap(([key, value]): Array<[string, string]> => {
          const uri = value.get("uri").string();

          return uri === undefined ? [] : [[key, uri]];
        }),
    );
    const run: Run = { node, tool, components, rulesById, bases };

    for (const result of node.get("results").items()) {
      if (!SarifReport.closed(result)) {
        this.readResult(result, run);
      }
    }
  }

  /** Results that are not open problems: passes, absent from the baseline, or accepted suppressions. */
  private static closed(result: JsonNode): boolean {
    const kind = result.get("kind").string();

    if ((kind && !SarifReport.OPEN_KINDS.has(kind)) || result.get("baselineState").string() === "absent") {
      return true;
    }

    return result
      .get("suppressions")
      .items()
      .some((s) => {
        const status = s.get("status").string();

        return !status || status === "accepted";
      });
  }

  private readResult(result: JsonNode, run: Run): void {
    const rule = SarifReport.ruleOf(result, run);
    const ruleId = result.get("ruleId").string() ?? result.get("rule").get("id").string() ?? rule?.get("id").string();
    const uri = SarifReport.uriOf(result, run);

    // A project-level finding (no file) has nothing to attach it to.
    if (!ruleId || uri === undefined) {
      return;
    }

    const rel = this.locations.projectPath(uri);

    if (rel === null) {
      this.out.outside++;

      return;
    }

    if (this.input.accept && !this.input.accept(rel)) {
      this.out.otherProject++;

      return;
    }

    const id = ExternalRules.id(run.tool, ruleId);
    const info = this.out.rules.get(id) ?? SarifReport.ruleInfo(id, run.tool, ruleId, rule);
    const region = result.get("locations").get(0).get("physicalLocation").get("region");
    const level = result.get("level").string() ?? rule?.get("defaultConfiguration").get("level").string();

    this.out.rules.set(id, info);

    this.out.findings.push({
      id,
      path: rel,
      range: ReportLocations.range(
        region.get("startLine").value,
        region.get("startColumn").value,
        region.get("endLine").value,
        region.get("endColumn").value,
      ),
      message: SarifReport.text(result.get("message"), rule) ?? info.name,
      level: ExternalRules.level(level ?? "warning"),
    });
  }

  /** The rule of a result: by its index in its tool component, else by its id. */
  private static ruleOf(result: JsonNode, run: Run): JsonNode | undefined {
    const ref = result.get("rule");
    const component = run.components[ref.get("toolComponent").get("index").number() ?? 0] ?? run.components[0];
    const index = result.get("ruleIndex").number() ?? ref.get("index").number();
    const byIndex = index === undefined ? undefined : component?.get("rules").get(index);

    if (byIndex?.exists) {
      return byIndex;
    }

    return run.rulesById.get(result.get("ruleId").string() ?? ref.get("id").string() ?? "");
  }

  /** The URI of a result's file, through the run's artifacts and URI bases; undefined when it has none. */
  private static uriOf(result: JsonNode, run: Run): string | undefined {
    let artifact = result.get("locations").get(0).get("physicalLocation").get("artifactLocation");
    const index = artifact.get("index").number();

    if (artifact.exists && !artifact.get("uri").exists && index !== undefined) {
      artifact = run.node.get("artifacts").get(index).get("location");
    }

    const uri = artifact.get("uri").string();
    const base = run.bases.get(artifact.get("uriBaseId").string() ?? "");

    if (uri === undefined || base === undefined || /^[a-z]+:/i.test(uri)) {
      return uri;
    }

    const folder = base.endsWith("/") ? base : `${base}/`;

    // A base that is no absolute URI is a folder of the project.
    return URL.canParse(uri, folder) ? new URL(uri, folder).href : folder + uri;
  }

  /** What a report says about a rule: its name, description, documentation and whether it is about security. */
  private static ruleInfo(id: string, tool: string, ruleId: string, rule: JsonNode | undefined) {
    const tags = rule?.get("properties").get("tags").items() ?? [];
    const helpUri = rule?.get("helpUri").string() ?? rule?.get("help").get("uri").string();
    const description =
      rule?.get("fullDescription").get("text").string() ?? rule?.get("shortDescription").get("text").string();

    return {
      id,
      tool,
      ruleId,
      name: rule?.get("shortDescription").get("text").string() ?? rule?.get("name").string() ?? ruleId,
      ...(description && { description }),
      ...(helpUri && { helpUri }),
      security:
        tags.some((t) => (t.string() ?? "").toLowerCase() === "security") ||
        (rule?.get("properties").get("security-severity").exists ?? false),
    };
  }

  /** The text of a result's message: its own, or the rule's message string, with `{0}` arguments filled in. */
  private static text(message: JsonNode, rule: JsonNode | undefined): string | undefined {
    const id = message.get("id").string();
    const text =
      message.get("text").string() ?? (id ? rule?.get("messageStrings").get(id).get("text").string() : undefined);
    const args = message.get("arguments");

    if (!text || !args.isArray) {
      return text;
    }

    return text.replaceAll(/\{(\d+)\}/g, (all, i: string) => {
      const arg = args.get(Number(i));

      return arg.exists ? String(arg.string() ?? arg.number() ?? arg.value) : all;
    });
  }
}
