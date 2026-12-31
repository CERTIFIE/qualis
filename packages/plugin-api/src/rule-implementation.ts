import type { RuleDefinition } from "@qualis/schema";

/**
 * A rule as a plugin implements it: its definition, and the hooks RuleRunner calls with the rule's context. `visit`
 * sees every node of the syntax tree; `check` runs once per file, after the visit.
 */
export interface RuleImplementation<Node, Context> {
  definition: RuleDefinition;
  visit?: (node: Node, context: Context) => void;
  check?: (context: Context) => void;
}
