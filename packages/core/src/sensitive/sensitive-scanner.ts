import { Suppressions } from "@qualis/plugin-api";
import { ContactData } from "./contact-data.js";
import { KeyMaterial } from "./key-material.js";
import { KnownTokens } from "./known-tokens.js";
import { PersonalIdentifiers } from "./personal-identifiers.js";
import { PersonalRecords } from "./personal-records.js";
import { SecretFiles } from "./secret-files.js";
import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";
import { SensitiveRules } from "./sensitive-rules.js";
import { WrittenCredentials } from "./written-credentials.js";

/** Looks for secrets and personal data in the text of a file. */
export class SensitiveScanner {
  /** From the most specific: where two find the same value, the first one reports it. */
  private static readonly DETECTORS: readonly SensitiveDetector[] = [
    new KeyMaterial(),
    new KnownTokens(),
    new WrittenCredentials(),
    new SecretFiles(),
    new PersonalIdentifiers(),
    new PersonalRecords(),
    new ContactData(),
  ];

  /** What the file holds, in the order of the text, without what its `qualis-ignore` comments accept. */
  static scan(file: SensitiveFile): SensitiveFinding[] {
    const accepted = SensitiveScanner.suppressions(file);

    return SensitiveScanner.find(file).filter(({ rule, start }) => {
      return !accepted.isSuppressed(`${SensitiveRules.PLUGIN_ID}:${rule}`, file.lines.lineOf(start));
    });
  }

  /** What the file holds, in the order of the text, accepted or not. */
  static find(file: SensitiveFile): SensitiveFinding[] {
    const found: SensitiveFinding[] = [];

    for (const finding of SensitiveScanner.DETECTORS.flatMap((detector) => detector.find(file))) {
      const isKnown = found.some((f) => f.start < finding.end && finding.start < f.end);

      if (!isKnown) {
        found.push(finding);
      }
    }

    return found.sort((a, b) => a.start - b.start);
  }

  /** The directives of any line: how a comment is written depends on the language of the file. */
  private static suppressions({ text, lines }: SensitiveFile): Suppressions {
    const comments = [...text.matchAll(/qualis-ignore-[^\r\n]*/g)].map((match) => {
      const line = lines.lineOf(match.index);

      return { startLine: line, endLine: line, text: match[0] };
    });

    return Suppressions.parse(comments);
  }
}
