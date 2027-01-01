import type { SensitiveDetector } from "./sensitive-detector.js";
import type { SensitiveFile } from "./sensitive-file.js";
import type { SensitiveFinding } from "./sensitive-finding.js";

/** Files that hold secrets by their nature, and belong in `.gitignore` whatever they contain today. */
export class SecretFiles implements SensitiveDetector {
  private static readonly EXTENSIONS: ReadonlyMap<string, string> = new Map([
    [".p12", "key store"],
    [".pfx", "key store"],
    [".jks", "key store"],
    [".keystore", "key store"],
    [".kdbx", "password database"],
    [".tfstate", "Terraform state"],
  ]);

  private static readonly NAMES: ReadonlyMap<string, string> = new Map([
    [".netrc", "file of login credentials"],
    ["_netrc", "file of login credentials"],
    [".pgpass", "file of login credentials"],
    [".git-credentials", "file of login credentials"],
    [".htpasswd", "file of login credentials"],
  ]);

  /** The key every Android SDK creates with the same public password. */
  private static readonly SHARED = "debug.keystore";

  find(file: SensitiveFile): SensitiveFinding[] {
    const what = SecretFiles.kindOf(file);

    return what === undefined ? [] : [{ rule: "secret-file", what, start: 0, end: 0 }];
  }

  private static kindOf(file: SensitiveFile): string | undefined {
    if (file.isTemplate || file.name === SecretFiles.SHARED) {
      return undefined;
    }

    // `.env.development` and `.env.production` often hold shared defaults: only their content is checked.
    if (/^\.env(?:\.(?:[a-z]+\.)?local)?$/.test(file.name)) {
      return SecretFiles.hasValues(file.text) ? "file of environment variables" : undefined;
    }

    return SecretFiles.NAMES.get(file.name) ?? SecretFiles.EXTENSIONS.get(file.extension);
  }

  /** Whether a line gives a value to a variable: a file of empty variables is a template. */
  private static hasValues(text: string): boolean {
    return text.split("\n").some((line) => {
      const separator = line.indexOf("=");

      return separator > 0 && !line.trimStart().startsWith("#") && line.slice(separator + 1).trim() !== "";
    });
  }
}
