export type Look = "read" | "hero";
export type Mode = "light" | "dark" | "auto";

/**
 * The look of the UI, as the reader chose it: `read`, simple and light, or `hero`, light, dark or as the system. The
 * mode is remembered while `read` is shown, and comes back with `hero`.
 */
export class Theme {
  static readonly COOKIE = "qualis-theme";
  private static readonly MODES: readonly string[] = ["light", "dark", "auto"] satisfies Mode[];
  readonly look: Look;
  readonly mode: Mode;
  /** The lines of the hero look move. */
  readonly moves: boolean;

  constructor(look: Look, mode: Mode, moves: boolean) {
    this.look = look;
    this.mode = mode;
    this.moves = moves;
  }

  /** The theme written by `toString`; what is missing or unknown is as in the theme without a choice. */
  static parse(text: string | undefined): Theme {
    const [look, mode, lines] = (text ?? "").split(".");

    return new Theme(look === "read" ? "read" : "hero", Theme.isMode(mode) ? mode : "auto", lines !== "still");
  }

  private static isMode(text: string | undefined): text is Mode {
    return text !== undefined && Theme.MODES.includes(text);
  }

  with({ look = this.look, mode = this.mode, moves = this.moves }: Partial<Pick<Theme, "look" | "mode" | "moves">>) {
    return new Theme(look, mode, moves);
  }

  toString(): string {
    return [this.look, this.mode, this.moves ? "moving" : "still"].join(".");
  }
}
