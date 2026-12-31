import type { Rating } from "@qualis/schema";

/** Colours and weights of the text on a terminal; plain text elsewhere, or with NO_COLOR. */
export class Style {
  private static readonly USE_COLOR = process.stdout.isTTY && !process.env["NO_COLOR"];

  private static readonly RATING: Record<Rating, (text: string) => string> = {
    A: (text) => Style.green(text),
    B: (text) => Style.green(text),
    C: (text) => Style.yellow(text),
    D: (text) => Style.red(text),
    E: (text) => Style.red(text),
  };

  static bold(text: string): string {
    return Style.paint(1, text);
  }

  static dim(text: string): string {
    return Style.paint(2, text);
  }

  static red(text: string): string {
    return Style.paint(31, text);
  }

  static green(text: string): string {
    return Style.paint(32, text);
  }

  static yellow(text: string): string {
    return Style.paint(33, text);
  }

  /** A rating in its colour. */
  static rating(rating: Rating): string {
    return Style.RATING[rating](rating);
  }

  /** A rating in its colour, bold. */
  static boldRating(rating: Rating): string {
    return Style.RATING[rating](Style.bold(rating));
  }

  private static paint(code: number, text: string): string {
    return Style.USE_COLOR ? `\x1b[${code}m${text}\x1b[0m` : text;
  }
}
