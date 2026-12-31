import path from "node:path";

/** How the messages name a file: relative to the current folder. */
export class ShownPath {
  static of(file: string): string {
    return path.relative(process.cwd(), file) || file;
  }
}
