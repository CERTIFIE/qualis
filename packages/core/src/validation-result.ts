/** Whether data follows a schema, and the first errors when it does not. */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
}
