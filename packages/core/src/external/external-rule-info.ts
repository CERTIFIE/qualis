/** What a report says about one rule of the tool. */
export interface ExternalRuleInfo {
  id: string;
  /** Tool name as written in the report. */
  tool: string;
  /** Rule id in the tool. */
  ruleId: string;
  name: string;
  description?: string;
  helpUri?: string;
  /** The tool tags the rule as a security finding. */
  security: boolean;
}
