import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/** Email addresses and telephone numbers of people, less the ones a project publishes on purpose. */
export class ContactData implements SensitiveDetector {
  private static readonly EMAIL =
    /(?<![\w/:.+%-]|\\)(?:mailto:)?([a-z0-9][\w.+%-]{0,63})@((?:[a-z0-9-]{1,63}\.){1,5}[a-z]{2,24})(?![\w@/-]|:[\w/~])/gi;

  /** `+39 333 1234567`, on a line that speaks of telephones. */
  private static readonly PHONE = /(?<![\w.+-])\+\d(?:[ .()/-]{0,2}\d){8,14}(?![\w-])/g;
  private static readonly PHONE_WORDS =
    /phone|telefon|\btel\b|mobile|cellulare|\bcell\b|handy|movil|m\u00f3vil|fax|whatsapp/i;

  /** Files where a project names its authors and contacts. */
  private static readonly CONTACT_FILES =
    /^(?:readme|licen[cs]e|copying|notice|authors|contributors|maintainers|codeowners|security|contributing|code_of_conduct|changelog|support|\.mailmap)(?:[.-]|$)|^(?:package|composer|bower|manifest|plugin)\.json$|^(?:pyproject|cargo)\.toml$|^(?:pom\.xml|setup\.(?:py|cfg)|directory\.build\.props)$|\.(?:csproj|nuspec|gemspec|podspec)$/;

  /** Files and lines that credit an author: the licence asks to keep them. */
  private static readonly LICENSE_FILES = /licen[cs]e|notice/;
  private static readonly CREDIT = /copyright|\(c\)|©|@?author|licen[cs]e|contributor|maintainer|co-authored-by/i;

  /** Addresses of a function, not of a person, and names used in examples. */
  private static readonly ROLES =
    /^(?:info|support|admin|administrator|hello|contact|contatti|sales|vendite|no-?reply|do-?not-?reply|security|privacy|dpo|help|office|team|dev|developers?|webmaster|postmaster|hostmaster|abuse|billing|press|jobs|careers|legal|root|git|test|tests|tester|user|username|example|name|you|your|foo|bar|baz|email|e-?mail|mail|me|someone|alice|bob|john|jane|(?:john|jane)[._]?(?:doe|smith)|mario[._]?rossi|max[._]?mustermann|notifications?|bot|service|system)\d*$/i;

  private static readonly NOT_PEOPLE =
    /(?:^|\.)(?:example|test|invalid|localhost|local|internal)$|(?:^|\.)(?:example\.\w+|test\.\w+|domain\.\w+|yourdomain\.\w+|yourcompany\.\w+|company\.com|acme\.\w+|foo\.\w+|bar\.\w+|email\.com|noreply\.github\.com|gserviceaccount\.com|contoso\.com|fabrikam\.com)$/i;

  /** What follows the `@` in the name of a file (`logo@2x.png`) or of a package (`pkg@1.0.tgz`). */
  private static readonly FILE_ENDINGS =
    /\.(?:png|jpe?g|gif|svg|webp|avif|ico|css|scss|js|mjs|cjs|jsx|ts|tsx|json|tgz|zip|map|html?|vue|py|php|java|cs|go|rb|sh|yml|yaml|service)$/i;

  find(file: SensitiveFile): SensitiveFinding[] {
    const isCredit = ContactData.LICENSE_FILES.test(file.name) || ContactData.CONTACT_FILES.test(file.name);

    if (file.isLockfile || isCredit) {
      return [];
    }

    return [...ContactData.emails(file), ...ContactData.phones(file)];
  }

  private static emails(file: SensitiveFile): SensitiveFinding[] {
    return [...file.text.matchAll(ContactData.EMAIL)]
      .filter(([, local = "", domain = ""]) => ContactData.isPersonal(local, domain))
      .filter((m) => !ContactData.CREDIT.test(ContactData.before(file, m.index)))
      .map((m) => ({ rule: "contact-data", what: "email address", start: m.index, end: m.index + m[0].length }));
  }

  private static phones(file: SensitiveFile): SensitiveFinding[] {
    return [...file.text.matchAll(ContactData.PHONE)]
      .filter((m) => ContactData.PHONE_WORDS.test(file.lineAt(m.index)) && !ContactData.isExamplePhone(m[0]))
      .map((m) => ({ rule: "contact-data", what: "telephone number", start: m.index, end: m.index + m[0].length }));
  }

  /** The start of the line of an offset, up to it; a part of it in minified code. */
  private static before({ text, lines }: SensitiveFile, offset: number): string {
    return text.slice(Math.max(lines.startOf(lines.lineOf(offset)), offset - 200), offset);
  }

  private static isPersonal(local: string, domain: string): boolean {
    return (
      !ContactData.ROLES.test(local) && !ContactData.NOT_PEOPLE.test(domain) && !ContactData.FILE_ENDINGS.test(domain)
    );
  }

  /** `+1 555 …` is reserved for fiction; a few digits repeated or in sequence are an example. */
  private static isExamplePhone(value: string): boolean {
    const digits = value.replaceAll(/\D/g, "");

    return /^1\d{0,3}555/.test(digits) || /12345|(\d)\1{4}/.test(digits) || new Set(digits).size < 4;
  }
}
