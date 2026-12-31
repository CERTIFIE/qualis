import { PersonalFields, type PersonalField } from "./personal-fields.js";
import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/** A value of a field about a person, and where it is. */
type FieldValue = { field: PersonalField; line: number; start: number; end: number };

/**
 * Names and postal addresses. A name alone cannot be told from any other word, so it is found through its context: a
 * record (an object, an element, a row) that gives at least two fields of the same person.
 */
export class PersonalRecords implements SensitiveDetector {
  /** `firstName: "…"`, `"cognome": "…"`. */
  private static readonly QUOTED = /([\p{L}\w-]{2,40})["']?[ \t]{0,20}[:=][ \t]{0,20}(["'])([^"'\r\n]{2,200})\2/gu;
  private static readonly UNQUOTED =
    /^[ \t-]{0,80}([\p{L}\w-]{2,40})[ \t]{0,20}[:=][ \t]{0,20}([^\s"'][^"'\r\n#]{1,200})$/gmu;
  private static readonly ELEMENT = /<([\p{L}\w:-]{2,40})>([^<>\r\n]{2,200})<\//gu;

  /** An Italian address with its postal code: `Via …, 20121 Milano`. */
  private static readonly ITALIAN_ADDRESS =
    /\b(?:Via|Viale|Piazza|Piazzale|Corso|Largo|Vicolo|Strada) \p{Lu}[\p{L}'’. ]{2,50}?,? ?\d{1,4}(?:\/?[A-Za-z])?(?:,| -|,? -)? \d{5} \p{Lu}/gu;

  /** Lines between the fields of the same record. */
  private static readonly RECORD_LINES = 8;

  /** Labels and messages for the reader, not data. */
  private static readonly TRANSLATIONS =
    /(?:^|\/)(?:i18n|l10n|locales?|lang|langs|languages?|translations?|dictionaries|messages)(?:\/|\.)|\.(?:resx|po|pot|xlf|xliff|strings)$/i;

  find(file: SensitiveFile): SensitiveFinding[] {
    if (file.isLockfile || PersonalRecords.TRANSLATIONS.test(file.file)) {
      return [];
    }

    const separated = file.extension === ".csv" || file.extension === ".tsv";
    const found = separated ? PersonalRecords.rows(file) : PersonalRecords.records(file);

    if (file.extension === ".sql") {
      found.push(...PersonalRecords.inserts(file));
    }

    const addresses = [...file.text.matchAll(PersonalRecords.ITALIAN_ADDRESS)].map((m) =>
      PersonalRecords.finding(m.index, m.index + m[0].length),
    );
    const inRecord = (a: SensitiveFinding) => found.some((f) => f.start < a.end && a.start < f.end);

    return [...found, ...addresses.filter((a) => !inRecord(a))];
  }

  /** The values of the records of the file: a record without a name or an address is left to the other rules. */
  private static records(file: SensitiveFile): SensitiveFinding[] {
    const values = [
      ...PersonalRecords.values(file, PersonalRecords.QUOTED, 3),
      ...(file.isData ? PersonalRecords.values(file, PersonalRecords.UNQUOTED, 2) : []),
      ...PersonalRecords.values(file, PersonalRecords.ELEMENT, 2),
    ].sort((a, b) => a.start - b.start);
    const records: FieldValue[][] = [];

    for (const value of values) {
      const record = records.at(-1);
      const first = record?.[0];
      const isSame =
        first &&
        value.line - first.line <= PersonalRecords.RECORD_LINES &&
        !record.some((v) => v.field === value.field);

      if (isSame) {
        record.push(value);
      } else {
        records.push([value]);
      }
    }

    return records
      .filter((record) => PersonalRecords.isPerson(record.map((v) => v.field)))
      .map((record) => PersonalRecords.finding(record[0]?.start ?? 0, record.at(-1)?.end ?? 0));
  }

  private static values(file: SensitiveFile, pattern: RegExp, group: number): FieldValue[] {
    return [...file.text.matchAll(pattern)].flatMap((match) => {
      const field = PersonalFields.of(match[1] ?? "");
      const value = match[group] ?? "";

      if (field === undefined || !PersonalFields.isValue(field, value)) {
        return [];
      }

      const start = match.index + match[0].lastIndexOf(value);

      return [{ field, line: file.lines.lineOf(start), start, end: start + value.length }];
    });
  }

  /** The rows of a table of people, by the names of its columns. */
  private static rows(file: SensitiveFile): SensitiveFinding[] {
    const header = file.lines.lineText(1);
    const separator = [";", "\t", "|", ","].find((s) => header.includes(s));

    if (separator === undefined) {
      return [];
    }

    const columns = header.split(separator).map((name) => PersonalFields.of(name));
    const found: SensitiveFinding[] = [];
    let start = 0;

    for (const line of file.text.split("\n")) {
      const cells = line.split(separator).map((cell) => cell.trim().replaceAll(/^"|"$/g, ""));
      const fields = columns.filter(
        (field, i): field is PersonalField => field !== undefined && PersonalFields.isValue(field, cells[i] ?? ""),
      );

      if (PersonalRecords.isPerson(fields)) {
        found.push(PersonalRecords.finding(start, start + line.trimEnd().length));
      }

      start += line.length + 1;
    }

    return found;
  }

  /** `INSERT INTO customers (nome, cognome) VALUES (…)`: the statements that name the fields of a person. */
  private static inserts(file: SensitiveFile): SensitiveFinding[] {
    const statement =
      /\binsert\s{1,20}into\s{1,20}[^\s(]{1,200}\s{0,20}\(([^()]{1,2000})\)\s{0,20}values\s{0,20}\([^\r\n]{0,2000}/gi;

    return [...file.text.matchAll(statement)]
      .filter(([, columns = ""]) =>
        PersonalRecords.isPerson(
          columns.split(",").flatMap((name) => {
            const field = PersonalFields.of(name);

            return field === undefined ? [] : [field];
          }),
        ),
      )
      .map((m) => PersonalRecords.finding(m.index, m.index + m[0].length));
  }

  /** Two different fields, one of which is a name or an address. */
  private static isPerson(fields: readonly PersonalField[]): boolean {
    const isNamed = fields.some((f) => f !== "birth" && f !== "contact" && f !== "identifier");

    return isNamed && new Set(fields).size > 1;
  }

  private static finding(start: number, end: number): SensitiveFinding {
    return { rule: "personal-record", what: "name or postal address", start, end };
  }
}
