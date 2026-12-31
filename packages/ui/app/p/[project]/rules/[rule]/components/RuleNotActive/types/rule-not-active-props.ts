/** Props of RuleNotActive: a rule that did not run in the analysis, and the rules that superseded it. */
export interface RuleNotActiveProps {
  id: string;
  supersededBy: string[];
  ruleHref: (id: string) => string;
}
