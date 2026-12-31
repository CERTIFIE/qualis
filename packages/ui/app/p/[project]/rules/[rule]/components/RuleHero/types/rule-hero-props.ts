import type { ActiveRule } from "@qualis/schema";

/** Props of RuleHero: the rule, how many issues it found, and the links to the rule list and to its issues. */
export interface RuleHeroProps {
  rule: ActiveRule;
  issueCount: number;
  rulesHref: string;
  issuesHref: string;
}
