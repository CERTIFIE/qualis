/** How the code of a language reads environment variables. */
export interface EnvironmentLanguage {
  extensions: readonly string[];
  /** Matches the comments and the strings; the comments are in the group `comment`. */
  tokens: RegExp;
  /** Matches what comes right before the name of a variable written as a string: `getenv(`. */
  calls: RegExp;
  /** Matches what comes right before a name written without quotes: `process.env.`. */
  members?: RegExp;
  /** Matches the object that holds the whole environment: `process.env`. */
  whole?: RegExp;
  /** Matches, after the name, a default of the kind only this language has. */
  fallback?: RegExp;
}
