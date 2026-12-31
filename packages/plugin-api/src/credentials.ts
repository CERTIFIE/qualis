/**
 * The credential check the bundled plugins share: a variable, field or key whose name says it holds a secret
 * (`password`, `apiKey`, `client_secret`…), given a literal value that looks like one rather than a label, a key name
 * or a placeholder.
 */
export class Credentials {
  private static readonly NAME =
    /(password|passwd|pwd|secret|api[_-]?key|access[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|client[_-]?secret)$/i;

  /** Values that stand for a secret without being one: `***`, `<password>`, `${SECRET}`, `{0}`. */
  private static readonly PLACEHOLDER = /^([.*xX#_<>{}[\]$%-]+|<[^>]*>|\$\{[^}]*\}|\{[^}]*\})$/;

  /** Whether a name says that its value is a secret. */
  static isCredentialName(name: string): boolean {
    return Credentials.NAME.test(name);
  }

  /**
   * Whether the literal value of a credential name looks like a secret: four characters or more, no white space (a
   * label or a message), not a placeholder, and not the name itself (`password = "password"`, a key name).
   */
  static looksLikeSecret(name: string, value: string): boolean {
    if (value.length < 4 || /\s/.test(value) || Credentials.PLACEHOLDER.test(value)) {
      return false;
    }

    return Credentials.normalized(value) !== Credentials.normalized(name);
  }

  private static normalized(text: string): string {
    return text.toLowerCase().replaceAll(/[^a-z0-9]/g, "");
  }
}
