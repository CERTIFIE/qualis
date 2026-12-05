// Importer of SARIF reports (v1 and v2).
import { LEVEL_RANK, toolSlug, externalRuleId, normalizeRange, projectPath } from "./external-model.js";
import type { ExternalLevel, ExternalImport, ExternalReportInput, Json } from "./external-model.js";

function sarifText(message: Json | undefined, rule: Json | undefined): string | undefined {
  if (!message) {
    return undefined;
  }

  let text: string | undefined = message.text ?? (message.id ? rule?.messageStrings?.[message.id]?.text : undefined);

  if (text && Array.isArray(message.arguments)) {
    text = text.replace(/\{(\d+)\}/g, (all, i) => (message.arguments[Number(i)] !== undefined ? String(message.arguments[Number(i)]) : all));
  }

  return text;
}

const V1_SUPPRESSED = new Set(["suppressedInSource", "suppressedExternally"]);

/** Converts a SARIF 1.0 run (the default format of the compilers' `ErrorLog`) to the 2.1 shape read below. */
function sarifV1Run(run: Json): Json {
  const text = (v: unknown) => (typeof v === "string" ? { text: v } : v);
  const rules = Object.entries((run.rules ?? {}) as Json).map(([id, r]: [string, Json]) => ({
    id: r?.id ?? id,
    name: r?.name,
    shortDescription: text(r?.shortDescription),
    fullDescription: text(r?.fullDescription),
    helpUri: r?.helpUri,
    defaultConfiguration: r?.defaultLevel ? { level: r.defaultLevel } : undefined,
    properties: r?.properties,
  }));

  return {
    tool: { driver: { name: run.tool?.name, rules } },
    results: ((run.results ?? []) as Json[]).map((r) => ({
      ruleId: r.ruleId,
      level: r.level === "pass" || r.level === "notApplicable" ? undefined : r.level,
      kind: r.level === "pass" ? "pass" : r.level === "notApplicable" ? "notApplicable" : undefined,
      message: text(r.message),
      suppressions: Array.isArray(r.suppressionStates) && r.suppressionStates.some((s: string) => V1_SUPPRESSED.has(s)) ? [{ kind: "inSource" }] : undefined,
      locations: ((r.locations ?? []) as Json[]).map((l) => ({
        physicalLocation: { artifactLocation: { uri: l.resultFile?.uri }, region: l.resultFile?.region },
      })),
    })),
  };
}

/** Whether a SARIF tool is the C# or Visual Basic compiler (a build error log). */
export function isCompiler(tool: string): boolean {
  return toolSlug(tool) === "roslyn";
}

export function importSarif(data: Json, input: ExternalReportInput, baseDir: string, roots: string[], out: ExternalImport): void {
  const v1 = typeof data.version === "string" && data.version.startsWith("1.");

  for (const original of (data.runs ?? []) as Json[]) {
    const run = v1 ? sarifV1Run(original) : original;
    const driver: Json = run.tool?.driver ?? {};
    const tool = String(driver.name ?? "SARIF");

    if (input.compilerOnly && !isCompiler(tool)) {
      continue;
    }

    const components: Json[] = [driver, ...((run.tool?.extensions ?? []) as Json[])];
    const byId = new Map<string, Json>();

    for (const c of components) {
      for (const r of (c.rules ?? []) as Json[]) {
        if (r?.id && !byId.has(r.id)) {
          byId.set(r.id, r);
        }
      }
    }

    const bases = new Map<string, string>();

    for (const [key, value] of Object.entries((run.originalUriBaseIds ?? {}) as Json)) {
      if (typeof value?.uri === "string") {
        bases.set(key, value.uri);
      }
    }

    for (const result of (run.results ?? []) as Json[]) {
      if (result.kind && result.kind !== "fail" && result.kind !== "review" && result.kind !== "open") {
        continue;
      }

      if (result.baselineState === "absent") {
        continue;
      }

      if (Array.isArray(result.suppressions) && result.suppressions.some((s: Json) => !s.status || s.status === "accepted")) {
        continue;
      }

      const component = components[result.rule?.toolComponent?.index ?? 0] ?? driver;
      const index = result.ruleIndex ?? result.rule?.index;
      const rule: Json | undefined =
        (typeof index === "number" ? component.rules?.[index] : undefined) ?? byId.get(result.ruleId ?? result.rule?.id);
      const ruleId: string | undefined = result.ruleId ?? result.rule?.id ?? rule?.id;

      if (!ruleId) {
        continue;
      }

      const physical: Json | undefined = result.locations?.[0]?.physicalLocation;
      let artifact: Json | undefined = physical?.artifactLocation;

      if (artifact && artifact.uri === undefined && typeof artifact.index === "number") {
        artifact = run.artifacts?.[artifact.index]?.location;
      }

      if (typeof artifact?.uri !== "string") {
        // project-level finding: no file to attach it to
        continue;
      }

      let uri: string = artifact.uri;
      const base = artifact.uriBaseId ? bases.get(artifact.uriBaseId) : undefined;

      if (base && !/^[a-z]+:/i.test(uri)) {
        uri = new URL(uri, base.endsWith("/") ? base : base + "/").href;
      }

      const rel = projectPath(uri, baseDir, roots);

      if (rel === null) {
        out.outside++;
        continue;
      }

      if (input.accept && !input.accept(rel)) {
        out.otherProject++;
        continue;
      }

      const id = externalRuleId(tool, ruleId);

      if (!out.rules.has(id)) {
        const tags: unknown[] = Array.isArray(rule?.properties?.tags) ? rule.properties.tags : [];
        const helpUri: string | undefined = rule?.helpUri ?? rule?.help?.uri;
        const description = rule?.fullDescription?.text ?? rule?.shortDescription?.text;

        out.rules.set(id, {
          id,
          tool,
          ruleId,
          name: rule?.shortDescription?.text ?? rule?.name ?? ruleId,
          ...(description && { description }),
          ...(helpUri && { helpUri }),
          security: tags.some((t) => String(t).toLowerCase() === "security") || rule?.properties?.["security-severity"] !== undefined,
        });
      }

      const region: Json = physical?.region ?? {};
      const level: ExternalLevel = result.level ?? rule?.defaultConfiguration?.level ?? "warning";

      out.findings.push({
        id,
        path: rel,
        range: normalizeRange(region.startLine, region.startColumn, region.endLine, region.endColumn),
        message: sarifText(result.message, rule) ?? out.rules.get(id)!.name,
        level: level in LEVEL_RANK ? level : "warning",
      });
    }
  }
}
