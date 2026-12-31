import { JsonNode } from "./json-node.js";

/** SARIF 1.0, the default format of the compilers' `ErrorLog`, converted to the 2.1 shape SarifReport reads. */
export class SarifV1 {
  private static readonly SUPPRESSED = new Set(["suppressedInSource", "suppressedExternally"]);

  /** Whether a report is SARIF 1.x. */
  static is(report: JsonNode): boolean {
    return report.get("version").string()?.startsWith("1.") ?? false;
  }

  /** A run of SARIF 1.0 in the shape of SARIF 2.1. */
  static run(run: JsonNode): JsonNode {
    const rules = run
      .get("rules")
      .entries()
      .map(([id, r]) => ({
        id: r.get("id").string() ?? id,
        name: r.get("name").value,
        shortDescription: SarifV1.message(r.get("shortDescription")),
        fullDescription: SarifV1.message(r.get("fullDescription")),
        helpUri: r.get("helpUri").value,
        defaultConfiguration: r.get("defaultLevel").exists ? { level: r.get("defaultLevel").value } : undefined,
        properties: r.get("properties").value,
      }));

    return new JsonNode({
      tool: { driver: { name: run.get("tool").get("name").value, rules } },
      results: run
        .get("results")
        .items()
        .map((r) => SarifV1.result(r)),
    });
  }

  private static result(r: JsonNode) {
    const level = r.get("level").string();
    const states = r
      .get("suppressionStates")
      .items()
      .map((s) => s.string() ?? "");

    return {
      ruleId: r.get("ruleId").value,
      level: level === "pass" || level === "notApplicable" ? undefined : level,
      kind: level === "pass" || level === "notApplicable" ? level : undefined,
      message: SarifV1.message(r.get("message")),
      suppressions: states.some((s) => SarifV1.SUPPRESSED.has(s)) ? [{ kind: "inSource" }] : undefined,
      locations: r
        .get("locations")
        .items()
        .map((l) => ({
          physicalLocation: {
            artifactLocation: { uri: l.get("resultFile").get("uri").value },
            region: l.get("resultFile").get("region").value,
          },
        })),
    };
  }

  /** A message of SARIF 1.0, a plain string, as a message object of 2.1. */
  private static message(node: JsonNode): unknown {
    const text = node.string();

    return text === undefined ? node.value : { text };
  }
}
