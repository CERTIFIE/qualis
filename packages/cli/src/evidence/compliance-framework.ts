import type { ComplianceRequirement } from "./compliance-requirement.js";

/** A law or standard, with the requirements to which an analysis brings evidence. */
export interface ComplianceFramework {
  name: string;
  /** The act or edition the references are from. */
  source: string;
  url: string;
  /** Whom it applies to. */
  appliesTo: string;
  requirements: ComplianceRequirement[];
}
