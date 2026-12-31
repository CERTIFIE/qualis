import type { ActiveRule } from "@qualis/schema";

/** Props of the cards of a rule's page that show the rule alone: RuleParameters and RuleDetails. */
export interface RuleCardProps {
  rule: ActiveRule;
}
