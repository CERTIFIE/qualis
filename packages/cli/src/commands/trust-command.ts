import path from "node:path";
import { ExitCodes } from "../exit-codes.js";
import { SafeText } from "../terminal/safe-text.js";
import { Style } from "../terminal/style.js";
import { TrustStore } from "../trust-store.js";

/** `qualis trust list` and `qualis trust revoke [dir]`: the answers to the trust question remembered for this user. */
export class TrustCommand {
  static readonly USAGE = "Usage: qualis trust list | qualis trust revoke [dir]\n";

  constructor(
    private readonly store: TrustStore = new TrustStore(),
    private readonly out: (text: string) => void = (text) => void process.stdout.write(text),
  ) {}

  /** Runs the subcommand; returns the exit code: 0, or 2 for a usage error. */
  run(args: readonly string[]): number {
    const [subcommand, folder, ...extra] = args;

    if (subcommand === "list" && folder === undefined) {
      this.list();

      return ExitCodes.ok;
    }

    if (subcommand === "revoke" && extra.length === 0) {
      this.revoke(path.resolve(folder ?? "."));

      return ExitCodes.ok;
    }

    this.out(TrustCommand.USAGE);

    return ExitCodes.error;
  }

  private list(): void {
    const entries = this.store.list();

    if (entries.length === 0) {
      this.out("No answer to the trust question is remembered.\n");

      return;
    }

    for (const e of entries) {
      const answer = e.trusted ? "trusted    " : "not trusted";

      this.out(`${answer}  ${Style.dim(e.date.slice(0, 10))}  ${SafeText.line(e.path)}\n`);
    }
  }

  private revoke(folder: string): void {
    const text = this.store.revoke(folder)
      ? `Forgot the answer for ${SafeText.line(folder)}: the next analysis asks again.\n`
      : `No answer is remembered for ${SafeText.line(folder)}.\n`;

    this.out(text);
  }
}
