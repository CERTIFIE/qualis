/**
 * What an analysis can bear on: the code against the rules (`code`), security tests (`testing`), known vulnerabilities
 * of the dependencies (`dependencies`), third-party components as supplies (`suppliers`), the list of the components
 * (`components`).
 */
export type EvidenceKind = "code" | "testing" | "dependencies" | "suppliers" | "components";

/** A requirement of a law or standard to which an analysis brings evidence. */
export interface ComplianceRequirement {
  /** Its place in the text, such as "Art. 21(2)(e)". */
  id: string;
  /** What it asks for, in short and in our words. */
  topic: string;
  kind: EvidenceKind;
}
