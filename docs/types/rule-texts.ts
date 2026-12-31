/** The texts of a rule that a person reads. */
export interface RuleTexts {
  id: string;
  name: string;
  description: string;
  rationale: string;
  exceptions?: string | undefined;
  params?: Array<{ name: string; description: string }> | undefined;
}
