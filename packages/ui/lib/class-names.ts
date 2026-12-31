/** Puts class names together. */
export class ClassNames {
  /** The names that are set, separated by spaces: `join("tab", isOpen && "open")`. */
  static join(...names: ReadonlyArray<string | false | null | undefined>): string {
    return names.filter(Boolean).join(" ");
  }
}
