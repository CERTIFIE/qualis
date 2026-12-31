type Layout = "project" | "solution";

/** The options `--as` and `--projects` of `analyze` and `init`. */
export class LayoutFlags {
  /** The value of `--as`, checked; undefined without the option. */
  static layout(as: string | undefined): Layout | undefined {
    if (as !== undefined && as !== "project" && as !== "solution") {
      throw new Error(`--as must be "project" or "solution", not "${as}"`);
    }

    return as;
  }

  /** The folders or globs of `--projects`, comma-separated; undefined without the option. */
  static projects(list: string | undefined): string[] | undefined {
    return list
      ?.split(",")
      .map((p) => p.trim())
      .filter(Boolean);
  }
}
