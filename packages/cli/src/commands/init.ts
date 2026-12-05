// qualis init
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { CONFIG_FILE_NAMES, DEFAULT_QUALITY_GATE, detectProjects, hasSeveralProjects, planLayout } from "@qualis/core";
import type { QualisConfig } from "@qualis/schema";
import { applyChoice, askLayout, canAsk, describeProjects, terminalPrompt } from "../solution.js";
import { layoutFlags, CONFIG_SCHEMA_URL, EXIT } from "../common.js";

export async function runInit(args: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args, allowPositionals: true, options: { as: { type: "string" }, projects: { type: "string" } } });
  const baseDir = path.resolve(positionals[0] ?? ".");
  const existing = CONFIG_FILE_NAMES.map((n) => path.join(baseDir, n)).find((f) => existsSync(f));

  if (existing) {
    process.stderr.write(`${existing} already exists.\n`);

    return EXIT.error;
  }

  const file = path.join(baseDir, CONFIG_FILE_NAMES[0]);
  let config: QualisConfig = {
    $schema: CONFIG_SCHEMA_URL,
    project: { name: path.basename(baseDir) },
    exclude: [],
    coverage: { reports: ["coverage/lcov.info", "**/coverage.cobertura.xml", "**/coverage.opencover.xml", "**/jacoco.xml", "**/jacocoTestReport.xml", "coverage.out"] },
    tests: { reports: ["**/junit.xml", "**/TestResults/*.trx"] },
    newCode: { reference: "auto" },
    rules: {},
    qualityGate: DEFAULT_QUALITY_GATE,
    output: { dir: ".qualis", formats: ["json", "sarif"] },
  };
  // Several projects in the folder: the same question as analyze, answered here once (design/cli-parity.md, 7.3).
  const flags = layoutFlags(values);

  if (flags.as !== undefined && flags.as !== "project" && flags.as !== "solution") {
    throw new Error(`--as must be "project" or "solution", not "${flags.as}"`);
  }

  if (flags.as === "project" && flags.projects) {
    throw new Error("--projects needs --as solution (or no --as)");
  }

  let note = "";

  if (flags.as === "project") {
    config = applyChoice(config, { as: "project" });
  } else if (flags.as === "solution" || flags.projects) {
    const plan = await planLayout(baseDir, {}, { as: "solution", ...(flags.projects && { projects: flags.projects }) });

    if (plan.kind === "solution") {
      config = applyChoice(config, { as: "solution", name: plan.name, ...(flags.projects && { projects: flags.projects }) });
    }
  } else {
    const detection = await detectProjects(baseDir);

    if (hasSeveralProjects(detection)) {
      if (canAsk()) {
        const prompt = terminalPrompt();

        try {
          config = applyChoice(config, (await askLayout(detection, prompt, { askSave: false })).choice);
        } finally {
          prompt.close();
        }
      } else {
        note =
          `This folder contains several projects:\n${describeProjects(detection)}\n` +
          `Set "layout": "project" or a "solution" section in ${CONFIG_FILE_NAMES[0]}, or run qualis init --as project | --as solution.\n`;
      }
    }
  }

  writeFileSync(file, JSON.stringify(config, null, 2) + "\n");
  process.stdout.write(`Created ${path.relative(process.cwd(), file)}${config.solution ? ` (solution "${config.solution.name}")` : ""}\n`);

  if (note) {
    process.stderr.write(note);
  }

  return EXIT.ok;
}
