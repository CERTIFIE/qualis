// A page of docs/content: its header (title, description) and its Markdown.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export class GuideFile {
  readonly body: string;
  /** What tells this text from the ones it had before. */
  readonly fingerprint: string;
  private readonly header: ReadonlyMap<string, string>;

  constructor(source: string) {
    const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
    const lines = match?.[1]?.split("\n") ?? [];

    this.header = new Map(
      lines.map((line) => {
        const i = line.indexOf(":");

        return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
      }),
    );

    this.body = source.slice(match?.[0].length ?? 0);
    this.fingerprint = createHash("sha256").update(source).digest("hex").slice(0, 16);
  }

  static read(file: string): GuideFile {
    return new GuideFile(readFileSync(file, "utf8"));
  }

  get title(): string | undefined {
    return this.header.get("title");
  }

  get description(): string {
    return this.header.get("description") ?? "";
  }

  /** In a translation, the fingerprint of the English file it was made from (`source: …`). */
  get translatedFrom(): string | undefined {
    return this.header.get("source");
  }
}
