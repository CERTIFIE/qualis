import { SafeText } from "./safe-text.js";

/** The workflow commands that make GitHub Actions show a message as an annotation of the run. */
export class GithubAnnotation {
  /** Whether qualis runs in GitHub Actions. */
  static enabled(): boolean {
    return process.env["GITHUB_ACTIONS"] === "true";
  }

  static error(message: string): string {
    return `::error title=Qualis::${GithubAnnotation.message(message)}`;
  }

  static securityWarning(message: string, file?: string): string {
    const property = file === undefined ? "" : `,file=${GithubAnnotation.property(file)}`;

    return `::warning title=Qualis security${property}::${GithubAnnotation.message(message)}`;
  }

  /** The message: `%`, CR and LF escaped, other control characters made visible. */
  private static message(text: string): string {
    return SafeText.lines(text).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  }

  /** A property value (`file=…`): `,` and `:` also escaped, so a file name cannot add properties. */
  private static property(text: string): string {
    return GithubAnnotation.message(text).replace(/,/g, "%2C").replace(/:/g, "%3A");
  }
}
