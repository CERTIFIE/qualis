/** A remembered answer to the trust question, in the user's own configuration file. */
export interface TrustEntry {
  /** Real path of the analysed folder. */
  path: string;
  trusted: boolean;
  /** When the answer was given, ISO 8601. */
  date: string;
  /** SHA-256 of what would run: the trust requests, the plugins and the executable linter configurations with their content. */
  fingerprint: string;
}
