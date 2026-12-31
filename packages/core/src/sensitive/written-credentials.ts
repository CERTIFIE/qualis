import { Credentials } from "@qualis/plugin-api";
import { Placeholders } from "./placeholders.js";
import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/**
 * Passwords and keys without a format of their own, found by the name they are given to: in configuration files, in the
 * code of languages no plugin analyses, in connection strings and in addresses with a user and a password.
 */
export class WrittenCredentials implements SensitiveDetector {
  /** `name = "value"`, `"name": "value"`, `name: 'value'`. */
  private static readonly QUOTED = /([\w.-]{2,80})["']?[ \t]{0,20}(?::=|=>|[:=])[ \t]{0,20}(["'])([^"'\r\n]{4,512})\2/g;

  /** `NAME=value`, `name: value`, on a line of their own. */
  private static readonly UNQUOTED =
    /^[ \t]{0,80}(?:export[ \t]|-[ \t])?[ \t]{0,20}([\w.-]{2,80})[ \t]{0,20}[:=][ \t]{0,20}([^\s"'#][^\s#]{3,512})[ \t]*(?:#.*)?$/gm;

  /** `<add key="ApiKey" value="…" />`, `<password>…</password>`. */
  private static readonly XML_PAIR =
    /\b(?:key|name)="([\w.:-]{2,80})"[ \t]{1,20}(?:serializeAs="String" )?value="([^"\r\n]{4,512})"/g;

  private static readonly XML_ELEMENT = /<([\w.:-]{2,80})>([^<>\r\n]{4,512})<\//g;

  /** `Server=db;User Id=app;Password=…;`. */
  private static readonly CONNECTION = /[;"' \t](?:password|pwd)[ \t]?=[ \t]?([^;"'\s]{4,128})/gi;
  private static readonly CONNECTION_OF = /(?:server|host|data source|user id|uid|username|database)[ \t]?=/i;

  /** `postgres://app:secret@db.internal/shop`. */
  private static readonly ADDRESS =
    /\b[a-z][a-z0-9+.-]{1,20}:\/\/([^\s:@/"'<>]{0,64}):([^\s:@/"'<>]{3,256})@([\w.-]{1,253})/gi;

  private static readonly LOCAL_HOST = /^(?:localhost|127\.|0\.0\.0\.0|(?:.*\.)?example(?:\.\w+)?$|host$|hostname$)/i;
  private static readonly DEFAULT_PASSWORD = /^(?:pass(?:word|wd)?|pwd|secret|user|root|admin|guest)$/i;

  find(file: SensitiveFile): SensitiveFinding[] {
    if (file.isLockfile || file.isTemplate) {
      return [];
    }

    const found = [...WrittenCredentials.connections(file.text), ...WrittenCredentials.addresses(file.text)];

    if (!file.analyzed) {
      found.push(...WrittenCredentials.named(file, WrittenCredentials.QUOTED, 3));
    }

    if (file.isData) {
      found.push(
        ...WrittenCredentials.named(file, WrittenCredentials.UNQUOTED, 2),
        ...WrittenCredentials.named(file, WrittenCredentials.XML_PAIR, 2),
        ...WrittenCredentials.named(file, WrittenCredentials.XML_ELEMENT, 2),
      );
    }

    return found;
  }

  /** The values given to the name of a credential; the name is the first group of the pattern, the value the `group`th. */
  private static named(file: SensitiveFile, pattern: RegExp, group: number): SensitiveFinding[] {
    return [...file.text.matchAll(pattern)].flatMap((match) => {
      const name = match[1] ?? "";
      const value = match[group] ?? "";
      const isSecret = Credentials.isCredentialName(name) && WrittenCredentials.isSecret(file, name, value);

      return isSecret ? [WrittenCredentials.finding(match, value)] : [];
    });
  }

  private static isSecret(file: SensitiveFile, name: string, value: string): boolean {
    if (!Credentials.looksLikeSecret(name, value) || Placeholders.isPlaceholder(value)) {
      return false;
    }

    // In a file of environment variables a word is a weak password; elsewhere it is a label or a name.
    return file.isEnvironment || !Placeholders.isWord(value);
  }

  private static connections(text: string): SensitiveFinding[] {
    return [...text.matchAll(WrittenCredentials.CONNECTION)].flatMap((match) => {
      const value = match[1] ?? "";
      const before = text.slice(Math.max(0, match.index - 300), match.index);
      const line = before.slice(before.lastIndexOf("\n") + 1);
      const isSecret =
        WrittenCredentials.CONNECTION_OF.test(line) &&
        !Placeholders.isPlaceholder(value) &&
        !WrittenCredentials.DEFAULT_PASSWORD.test(value);

      return isSecret ? [WrittenCredentials.finding(match, value)] : [];
    });
  }

  private static addresses(text: string): SensitiveFinding[] {
    return [...text.matchAll(WrittenCredentials.ADDRESS)].flatMap((match) => {
      const [, user = "", password = "", host = ""] = match;
      const isSecret =
        !WrittenCredentials.LOCAL_HOST.test(host) &&
        password !== user &&
        !WrittenCredentials.DEFAULT_PASSWORD.test(password) &&
        !Placeholders.isPlaceholder(password);

      return isSecret ? [WrittenCredentials.finding(match, password)] : [];
    });
  }

  private static finding(match: RegExpExecArray, value: string): SensitiveFinding {
    const start = match.index + match[0].lastIndexOf(value);

    return { rule: "written-credential", what: "password or key", start, end: start + value.length };
  }
}
