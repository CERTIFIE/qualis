import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import type { FileReport } from "@qualis/schema";

type MissingReason = "not-found" | "outside" | "too-large" | "binary";

export type SourceResult =
  | { mode: "embedded"; text: string }
  | { mode: "disk" | "disk-unverified" | "changed"; text: string; path: string }
  | { mode: "missing"; path: string; reason: MissingReason }
  | { mode: "no-folder" }
  | { mode: "not-analysed" };

/**
 * Where the file view gets the code from: the source embedded in the report, or the file in the project folder,
 * compared with the `sha256` the analyzer recorded (UTF-8 content without BOM).
 */
export class SourceReader {
  private static readonly MAX_BYTES = 2 * 1024 * 1024;

  static async read(file: FileReport, folder: string | null): Promise<SourceResult> {
    if (typeof file.source === "string") {
      return { mode: "embedded", text: file.source };
    }

    if (!folder) {
      return { mode: "no-folder" };
    }

    const target = path.resolve(/*turbopackIgnore: true*/ folder, file.path);
    const found = await SourceReader.locate(folder, target);

    if ("reason" in found) {
      return { mode: "missing", path: target, reason: found.reason };
    }

    const content = await readFile(found.real);

    if (content.subarray(0, 8000).includes(0)) {
      return { mode: "missing", path: target, reason: "binary" };
    }

    const text = SourceReader.withoutBom(content.toString("utf8"));

    return { mode: SourceReader.compare(text, file.sha256), text, path: target };
  }

  /** SHA-256 hex of text as the analyzer computes it: UTF-8, without a leading byte order mark. */
  static hash(text: string): string {
    return createHash("sha256").update(SourceReader.withoutBom(text), "utf8").digest("hex");
  }

  /** The real path of a file to show, or why it is not shown; links cannot lead out of the folder. */
  private static async locate(folder: string, target: string): Promise<{ real: string } | { reason: MissingReason }> {
    let root: string;
    let real: string;

    try {
      root = await realpath(folder);
      real = await realpath(target);
    } catch {
      return { reason: "not-found" };
    }

    if (!real.startsWith(root + path.sep)) {
      return { reason: real === root ? "not-found" : "outside" };
    }

    const info = await stat(real);

    if (!info.isFile()) {
      return { reason: "not-found" };
    }

    return info.size > SourceReader.MAX_BYTES ? { reason: "too-large" } : { real };
  }

  private static compare(text: string, sha256: string | undefined): "disk" | "disk-unverified" | "changed" {
    if (!sha256) {
      return "disk-unverified";
    }

    return SourceReader.hash(text) === sha256.toLowerCase() ? "disk" : "changed";
  }

  private static withoutBom(text: string): string {
    return text.startsWith("\uFEFF") ? text.slice(1) : text;
  }
}
