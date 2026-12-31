/** The texts of a rule in another language, by the names of its definition. */
export interface RuleTranslation {
  /** The fingerprint of the English texts it was translated from. */
  source: string;
  name: string;
  description: string;
  rationale: string;
  exceptions?: string;
  /** The descriptions of its parameters, by their names. */
  params?: Readonly<Record<string, string>>;
}
