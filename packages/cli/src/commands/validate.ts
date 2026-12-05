// qualis validate
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { loadConfig, validate } from "@qualis/core";
import type { Report } from "@qualis/schema";
import { findSolution, validateSolution } from "../solution.js";
import { EXIT } from "../common.js";

/**
 * Finds the report `qualis validate` checks: the file itself, or in a folder `report.json`,
 * then `<output.dir>/report.json` (output.dir from the folder's configuration, default `.qualis`).
 */
export function findReport(target: string, configFile?: string): string {
  const resolved = path.resolve(target);

  if (!existsSync(resolved)) {
    throw new Error(`No such file or folder: ${target}`);
  }

  if (!statSync(resolved).isDirectory()) {
    return resolved;
  }

  const own = path.join(resolved, "report.json");
  const candidates = [own];

  if (!existsSync(own)) {
    const outputDir = loadConfig(resolved, configFile).output.dir;

    candidates.push(path.join(path.resolve(resolved, outputDir), "report.json"));

    if (path.resolve(resolved, outputDir) !== path.join(resolved, ".qualis")) {
      candidates.push(path.join(resolved, ".qualis", "report.json"));
    }
  }

  const found = candidates.find((f) => existsSync(f) && statSync(f).isFile());

  if (found) {
    return found;
  }

  const tried = candidates.map((f) => path.relative(process.cwd(), f) || f).join(", ");

  throw new Error(`No report.json found in ${path.relative(process.cwd(), resolved) || "."} (looked for ${tried}). Run "qualis analyze" first or pass the report file.`);
}

export function runValidate(args: string[]): number {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { config: { type: "string", short: "c" } } });

  if (positionals.length > 1) {
    throw new Error("Usage: qualis validate [report.json | folder]");
  }

  const solution = findSolution(positionals[0] ?? ".", values.config);

  if (solution) {
    return validateSolution(solution);
  }

  const file = findReport(positionals[0] ?? ".", values.config);
  const shown = path.relative(process.cwd(), file) || file;
  const report = JSON.parse(readFileSync(file, "utf8")) as Report;
  const result = validate("report", report);

  if (result.valid) {
    process.stdout.write(`${shown}: valid Qualis report (schema ${report.schemaVersion})\n`);

    return EXIT.ok;
  }

  process.stderr.write(`${shown}: invalid report\n  ${result.errors.join("\n  ")}\n`);

  return EXIT.error;
}
