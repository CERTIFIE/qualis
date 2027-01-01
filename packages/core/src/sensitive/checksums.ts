/** The check digits of the identifiers of people, cards and bank accounts. */
export class Checksums {
  /** Values of the characters in odd positions of an Italian tax code, for 0-9 and A-Z (Ministerial Decree 23/12/1976). */
  private static readonly TAX_CODE_ODD = [
    1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10, 22, 25, 24, 23,
  ];

  /** Payment cards (ISO/IEC 7812): the Luhn formula. */
  static isCard(digits: string): boolean {
    let sum = 0;

    for (const [i, digit] of Array.from(digits).reverse().entries()) {
      const value = Number(digit) * (i % 2 === 0 ? 1 : 2);

      sum += value > 9 ? value - 9 : value;
    }

    return digits.length >= 13 && sum % 10 === 0;
  }

  /** International bank account numbers (ISO 13616): the remainder of 97. */
  static isIban(iban: string): boolean {
    let remainder = 0;

    for (const char of iban.slice(4) + iban.slice(0, 4)) {
      const value = Number.parseInt(char, 36);

      remainder = (remainder * (value > 9 ? 100 : 10) + value) % 97;
    }

    return remainder === 1;
  }

  /** Italian tax codes (codice fiscale) of 16 characters: the control letter. */
  static isItalianTaxCode(code: string): boolean {
    let sum = 0;

    for (const [i, char] of Array.from(code.slice(0, 15)).entries()) {
      const value = /\d/.test(char) ? Number(char) : char.charCodeAt(0) - 65;

      sum += i % 2 === 0 ? (Checksums.TAX_CODE_ODD[value] ?? 0) : value;
    }

    return code.length === 16 && code.charCodeAt(15) - 65 === sum % 26;
  }
}
