import { InputEndedError } from "./terminal/input-ended-error.js";
import { SafeText } from "./terminal/safe-text.js";
import type { Prompt } from "./terminal/prompt.js";
import { Style } from "./terminal/style.js";
import type { TrustRequest } from "./trust-request.js";

/** The trust question: shows exactly what would run and asks whether to run it. */
export class TrustQuestion {
  /**
   * Asks the question; `remembers` says that the answer will be remembered. Only a yes is a yes; null when the input
   * ended before an answer.
   */
  static async ask(requests: readonly TrustRequest[], open: () => Prompt, remembers: boolean): Promise<boolean | null> {
    const prompt = open();

    try {
      prompt.write(`${TrustQuestion.lines(requests, remembers).join("\n")}\n`);
      const answer = await prompt.ask("Run it? [y/N] ");

      return /^\s*y(es)?\s*$/i.test(answer);
    } catch (error) {
      if (error instanceof InputEndedError) {
        return null;
      }

      throw error;
    } finally {
      prompt.close();
    }
  }

  private static lines(requests: readonly TrustRequest[], remembers: boolean): string[] {
    const lines = [
      Style.yellow(Style.bold("The configuration of the analysed project asks to run its own code:")),
      ...requests.flatMap((request) => TrustQuestion.requestLines(request)),
      Style.dim(
        "It runs with your permissions. Allow it only for a repository you trust (--trust skips this question).",
      ),
    ];

    if (remembers) {
      lines.push(
        Style.dim(
          "The answer is remembered for this folder until what it runs changes; qualis trust revoke forgets it.",
        ),
      );
    } else if (requests.some((request) => request.pluginCode)) {
      lines.push(
        Style.dim("The answer is not remembered: not all the code of the plugins can be checked for changes."),
      );
    }

    return lines;
  }

  /** The lines of one project: exactly what would run, quoted, with control characters shown, so that the text cannot hide part of itself. */
  private static requestLines(r: TrustRequest): string[] {
    const where = r.project ? `${SafeText.line(r.project)}: ` : "";

    return [
      ...r.commands.map((c) => `  ${where}tests.run   ${SafeText.line(JSON.stringify(c))}`),
      ...r.plugins.map((p) => `  ${where}plugin      ${SafeText.line(p)}`),
      ...(r.builds ?? []).map((b) => `  ${where}build       ${SafeText.line(b)}`),
      ...(r.linters ?? []).map(
        (l) => `  ${where}linter      ${SafeText.line(l)} (its rule settings decide Qualis's equivalent rules)`,
      ),
    ];
  }
}
