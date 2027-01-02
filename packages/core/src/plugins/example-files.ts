/**
 * The files of an example of a rule. Most examples are one file. A rule about how files relate needs more: its
 * example starts each one with a comment that holds only its path (`// order.ts`, `# order.rb`).
 */
export class ExampleFiles {
  /** A path inside the folder of the example: no root and no `..`. */
  private static readonly HEADER = /^(?:\/\/|#) ([\w-]+(?:[./][\w-]+)+)$/;

  /** The contents by path; `single` is the path of an example that names no file. */
  static of(example: string, single: string): Map<string, string> {
    const lines = example.split("\n");

    if (!ExampleFiles.HEADER.test(lines[0] ?? "")) {
      return new Map([[single, example]]);
    }

    const files = new Map<string, string[]>();
    let current: string[] = [];

    for (const line of lines) {
      const name = ExampleFiles.HEADER.exec(line)?.[1];

      if (name === undefined) {
        current.push(line);
      } else {
        current = [];
        files.set(name, current);
      }
    }

    return new Map([...files].map(([name, content]) => [name, content.join("\n")]));
  }
}
