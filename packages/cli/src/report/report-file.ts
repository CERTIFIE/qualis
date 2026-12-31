import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { ConfigResolver } from "@qualis/core";
import type { Report } from "@qualis/schema";
import { ShownPath } from "../terminal/shown-path.js";

/** The report file that `validate` and `result` read. */
export class ReportFile {
  /**
   * Finds the report of a target: the file itself, or in a folder `report.json`, then `<output.dir>/report.json`
   * (output.dir from the folder's configuration, default `.qualis`).
   */
  static find(target: string, configFile?: string): string {
    const resolved = path.resolve(target);

    if (!existsSync(resolved)) {
      throw new Error(`No such file or folder: ${target}`);
    }

    if (!statSync(resolved).isDirectory()) {
      return resolved;
    }

    const candidates = ReportFile.candidates(resolved, configFile);
    const found = candidates.find((f) => existsSync(f) && statSync(f).isFile());

    if (found) {
      return found;
    }

    const folder = path.relative(process.cwd(), resolved) || ".";
    const tried = candidates.map((f) => ShownPath.of(f)).join(", ");

    throw new Error(
      `No report.json found in ${folder} (looked for ${tried}). Run "qualis analyze" first or pass the report file.`,
    );
  }

  /** The content of a report file, which may be any JSON: `isReport` and the schema tell. */
  static read(file: string): Report {
    return JSON.parse(readFileSync(file, "utf8")) as Report;
  }

  /** Whether the JSON has what the summary of a report needs. */
  static isReport(data: Partial<Report> | null): data is Report {
    return Boolean(data && typeof data === "object" && data.qualityGate && data.measures);
  }

  private static candidates(folder: string, configFile: string | undefined): string[] {
    const own = path.join(folder, "report.json");

    if (existsSync(own)) {
      return [own];
    }

    const output = path.resolve(folder, ConfigResolver.load(folder, configFile).output.dir);
    const usual = path.join(folder, ".qualis");
    const folders = output === usual ? [output] : [output, usual];

    return [own, ...folders.map((dir) => path.join(dir, "report.json"))];
  }
}
