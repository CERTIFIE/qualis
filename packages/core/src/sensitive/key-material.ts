import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/** Private keys and certificates, by the header of their text formats and by the extension of the binary ones. */
export class KeyMaterial implements SensitiveDetector {
  private static readonly HEADER =
    /-----BEGIN (?:(?:[A-Z0-9]{1,12} ){0,2}PRIVATE KEY(?: BLOCK)?|(?:TRUSTED )?CERTIFICATE)-----|^PuTTY-User-Key-File-\d:/gm;

  /** The first characters of the key, on the next line; `\n` written as an escape sequence in JSON and in `.env` files. */
  private static readonly BODY = /^(?:\s|\\[rn]|["'+,|>]){0,80}(?:[A-Z][\w-]{1,30}: |[A-Za-z0-9+/=]{16})/;

  /** How much of a key is looked at, to find where it ends. */
  private static readonly MAX_LENGTH = 20_000;

  private static readonly BINARY_CERTIFICATES = new Set([".cer", ".crt", ".der", ".p7b"]);

  find(file: SensitiveFile): SensitiveFinding[] {
    const found = [...file.text.matchAll(KeyMaterial.HEADER)].flatMap((match) => KeyMaterial.block(file.text, match));

    // A chain of certificates in a file is one thing to review.
    const certificate = found.find((f) => f.rule === "certificate");
    const keys = found.filter((f) => f.rule === "private-key");

    if (certificate) {
      return [...keys, certificate];
    }

    return file.text === "" && KeyMaterial.BINARY_CERTIFICATES.has(file.extension)
      ? [{ rule: "certificate", what: "certificate", start: 0, end: 0 }]
      : keys;
  }

  /** The key a header starts; nothing for a header alone, as in the code that writes or looks for one. */
  private static block(text: string, match: RegExpExecArray): SensitiveFinding[] {
    const [header] = match;
    const start = match.index;
    const rest = text.slice(start + header.length, start + header.length + KeyMaterial.MAX_LENGTH);

    if (header.startsWith("PuTTY")) {
      return [{ rule: "private-key", what: "private key", start, end: start + header.length + rest.length }];
    }

    if (!KeyMaterial.BODY.test(rest)) {
      return [];
    }

    const footer = /-----END [A-Z0-9 ]{1,40}-----/.exec(rest);
    const end = start + header.length + (footer ? footer.index + footer[0].length : rest.length);
    const rule = header.includes("PRIVATE") ? "private-key" : "certificate";

    return [{ rule, what: rule === "certificate" ? "certificate" : "private key", start, end }];
  }
}
