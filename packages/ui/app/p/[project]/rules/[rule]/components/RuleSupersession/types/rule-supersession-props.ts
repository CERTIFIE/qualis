/** Props of RuleSupersession: the rules a rule replaces, the rules that replace it, and the link to a rule. */
export interface RuleSupersessionProps {
  supersedes: string[];
  supersededBy: string[];
  ruleHref: (id: string) => string;
}
