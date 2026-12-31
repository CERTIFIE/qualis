import type { PluginDiagnostic } from "@qualis/schema";
import type { EnabledRule } from "./plugin.js";
import type { RuleImplementation } from "./rule-implementation.js";

/**
 * Runs the rules of a plugin on one file: the enabled ones only, each with a context of its own, the `visit` hooks
 * over the syntax tree first and the `check` hooks after. A rule that throws does not stop the others: its failure
 * becomes an error diagnostic of the file.
 */
export class RuleRunner<Node, Context> {
  constructor(private readonly rules: readonly RuleImplementation<Node, Context>[]) {}

  /**
   * Runs the rules `enabled` lists. `context` builds the context of a rule from its parameters (the plugin's
   * `report` lives there); `traverse` walks the syntax tree of the file and calls `visit` on each node. Returns the
   * diagnostics of the rules that failed.
   */
  run(
    enabled: readonly EnabledRule[],
    context: (rule: RuleImplementation<Node, Context>, params: EnabledRule["params"]) => Context,
    traverse: (visit: (node: Node) => void) => void,
  ): PluginDiagnostic[] {
    const params = new Map(enabled.map((r) => [r.id, r.params]));
    const active = this.rules.filter((r) => params.has(r.definition.id));
    const contexts = new Map(active.map((rule) => [rule, context(rule, params.get(rule.definition.id) ?? {})]));
    const diagnostics: PluginDiagnostic[] = [];
    const guarded = (rule: RuleImplementation<Node, Context>, hook: (context: Context) => void) => {
      const ruleContext = contexts.get(rule);

      try {
        if (ruleContext !== undefined) {
          hook(ruleContext);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        diagnostics.push({ level: "error", message: `Rule ${rule.definition.id} failed: ${message}` });
      }
    };
    const visitors = active.filter((r) => r.visit);

    if (visitors.length > 0) {
      traverse((node) => {
        for (const rule of visitors) {
          guarded(rule, (ruleContext) => rule.visit?.(node, ruleContext));
        }
      });
    }

    for (const rule of active) {
      guarded(rule, (ruleContext) => rule.check?.(ruleContext));
    }

    return diagnostics;
  }
}
