import { Checksums } from "./checksums.js";
import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/** Tax codes, bank accounts and payment cards: found by their format and confirmed by their check digits. */
export class PersonalIdentifiers implements SensitiveDetector {
  /** Digits may be written as letters when two people have the same code (omocodia). */
  private static readonly TAX_CODE = /\b[A-Z]{6}[\dLMNP-V]{2}[A-EHLMPRST][\dLMNP-V]{2}[A-Z][\dLMNP-V]{3}[A-Z]\b/g;

  private static readonly IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g;

  /** In groups, or on a line that speaks of cards: a long number alone is often an identifier. */
  private static readonly GROUPED_CARD = /(?<![\w.-])[3-6]\d{3}([ -])\d{4}\1\d{4}\1\d{4}(?![\w.-])/g;
  private static readonly CARD = /(?<![\w.-])[3-6]\d{12,18}(?![\w.-])/g;
  private static readonly CARD_WORDS = /card|carta|karte|tarjeta|\bpan\b|visa|amex/i;

  private static readonly SOCIAL_SECURITY = /(?<![\w.-])(?!000|666|9)\d{3}-(?!00)\d{2}-(?!0000)\d{4}(?![\w.-])/g;
  private static readonly SOCIAL_SECURITY_WORDS = /\bssn\b|social.?security/i;

  /** The examples of the documentation of banks, card networks and public administrations, without spaces. */
  private static readonly EXAMPLES = new Set([
    "IT60X0542811101000000123456",
    "GB82WEST12345698765432",
    "GB29NWBK60161331926819",
    "GB33BUKB20201555555555",
    "DE89370400440532013000",
    "FR1420041010050500013M02606",
    "FR7630006000011234567890189",
    "ES9121000418450200051332",
    "4111111111111111",
    "4242424242424242",
    "4012888888881881",
    "4000056655665556",
    "5555555555554444",
    "5105105105105100",
    "5200828282828210",
    "2223003122003222",
    "378282246310005",
    "371449635398431",
    "6011111111111117",
    "6011000990139424",
    "3530111333300000",
    "3566002020360505",
    "078-05-1120",
    "123-45-6789",
  ]);

  find(file: SensitiveFile): SensitiveFinding[] {
    // The numbers of a drawing are coordinates.
    if (file.isLockfile || file.extension === ".svg") {
      return [];
    }

    const { text } = file;
    const near = (words: RegExp) => (match: RegExpExecArray) => words.test(file.lineAt(match.index));

    return [
      ...PersonalIdentifiers.matches(text, PersonalIdentifiers.TAX_CODE, "Italian tax code").filter((f) =>
        PersonalIdentifiers.isTaxCode(text.slice(f.start, f.end)),
      ),
      ...PersonalIdentifiers.matches(text, PersonalIdentifiers.IBAN, "IBAN").filter((f) =>
        Checksums.isIban(PersonalIdentifiers.compact(text.slice(f.start, f.end))),
      ),
      ...[
        ...PersonalIdentifiers.matches(text, PersonalIdentifiers.GROUPED_CARD, "payment card number"),
        ...PersonalIdentifiers.matches(
          text,
          PersonalIdentifiers.CARD,
          "payment card number",
          near(PersonalIdentifiers.CARD_WORDS),
        ),
      ].filter((f) => Checksums.isCard(PersonalIdentifiers.compact(text.slice(f.start, f.end)))),
      ...PersonalIdentifiers.matches(
        text,
        PersonalIdentifiers.SOCIAL_SECURITY,
        "social security number",
        near(PersonalIdentifiers.SOCIAL_SECURITY_WORDS),
      ),
    ];
  }

  /** The matches that are not known examples. */
  private static matches(
    text: string,
    pattern: RegExp,
    what: string,
    accept: (match: RegExpExecArray) => boolean = () => true,
  ): SensitiveFinding[] {
    return [...text.matchAll(pattern)]
      .filter((m) => !PersonalIdentifiers.EXAMPLES.has(m[0].replaceAll(/ |(?<=\d{4})-(?=\d{4})/g, "")) && accept(m))
      .map((m) => ({ rule: "personal-identifier", what, start: m.index, end: m.index + m[0].length }));
  }

  /** The control letter is right, and the person is not the one of every example: Mario Rossi, Mario Bianchi. */
  private static isTaxCode(code: string): boolean {
    return !/^(?:RSS|BNC)MRA/.test(code) && Checksums.isItalianTaxCode(code);
  }

  private static compact(value: string): string {
    return value.replaceAll(/[ -]/g, "");
  }
}
