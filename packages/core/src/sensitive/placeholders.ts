/** Tells a value that stands for a secret, or for personal data, from a real one. */
export class Placeholders {
  /** `${SECRET}`, `$(secret)`, `{{ secret }}`, `%SECRET%`, `<secret>`, `***`, `#{secret}#`, `@secret@`, `!Ref secret`. */
  private static readonly REFERENCE = /^(?:[${%<*#@![]|\.\.\.)/;

  /** A value computed or read elsewhere: `env(…)`, `process.env.X`, `vault:…`, `secrets.X`, a path or an address. */
  private static readonly LOOKUP =
    /^(?:env|vault|secrets?|var|local|data|process|os|config|settings|ssm|arn|file|https?|op)(?:[.:(]|$)|^(?:\/|\.\.?\/|~\/)/i;

  private static readonly WORDS =
    /example|change[-_]?me|change[-_]?it|change[-_]?this|placeholder|place[-_]holder|dummy|redacted|sample|your[-_]|xxx|s3cr3t|insert[-_]|replace[-_]|not[-_]real|not[-_]set|not[-_]used|not-a-|1234567|abcdef|todo/i;

  /** Letters only, also joined by `-`, `_` or `.`: a word, a label or the name of a secret kept elsewhere. */
  private static readonly WORD = /^\p{L}[\p{L}_.-]*[:!?…*]{0,3}$/u;

  /** Whether the value of a credential is a reference, an example or a word, not a secret. */
  static isPlaceholder(value: string): boolean {
    return (
      Placeholders.REFERENCE.test(value) ||
      Placeholders.LOOKUP.test(value) ||
      Placeholders.WORDS.test(value) ||
      new Set(value).size < 4
    );
  }

  /** Whether the value is made of words: the label of a form, a translation, the name of a Kubernetes secret. */
  static isWord(value: string): boolean {
    return Placeholders.WORD.test(value);
  }

  /** Whether a token with a known prefix is an example of the format: a few characters repeated, or a word that says it. */
  static isExampleToken(value: string): boolean {
    return /example|redacted|your[-_]|x{6,}|\*{3,}|\.{3}/i.test(value) || new Set(value).size < 10;
  }
}
