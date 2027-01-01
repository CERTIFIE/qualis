import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runTool } from "@qualis/plugin-api";

/** What Qualis reads of a warning. */
export type Warning = {
  check_name: string;
  message: string;
  file: string;
  line: number | null;
  confidence: string;
};

export type Report = {
  warnings: Warning[];
  /** The files that Brakeman could not read. */
  errors: { error: string }[];
};

/** How sure Brakeman must be, as its option `--confidence-level` counts it. */
export const CONFIDENCE = { weak: 1, medium: 2, high: 3 } as const;

export type Settings = {
  confidence: keyof typeof CONFIDENCE;
  /** Also runs the checks that Brakeman leaves out. */
  optionalChecks: boolean;
  timeoutMinutes: number;
};

const REPORT = "report.json";
const CONFIG = "config.yml";

/** Variables that change what Ruby loads, which Bundler sets to run the Gemfile of a project. */
const LEFT_OUT = /^(?:BUNDLE_|BUNDLER_|RUBYOPT$|RUBYLIB$|RUBYGEMS_GEMDEPS$)/;

/**
 * Runs the Brakeman installed on the machine on an application, which it reads without running it. Its configuration is
 * an empty one: `config/brakeman.yml` of the analysed project could leave checks or files out, or name checks to load.
 */
export async function runBrakeman(application: string, settings: Settings): Promise<Report> {
  const folder = mkdtempSync(path.join(tmpdir(), "qualis-brakeman-"));

  try {
    writeFileSync(path.join(folder, CONFIG), "--- {}\n");

    const errors = await runTool(
      "brakeman",
      [
        "--quiet",
        "--no-pager",
        "--no-exit-on-warn",
        "--no-exit-on-error",
        `--config-file=${CONFIG}`,
        `--output=${REPORT}`,
        "--format=json",
        `--confidence-level=${CONFIDENCE[settings.confidence]}`,
        `--path=${application}`,
        ...(settings.optionalChecks ? ["--run-all-checks"] : []),
      ],
      {
        cwd: folder,
        interpreter: "ruby",
        withoutEnv: LEFT_OUT,
        install: "gem install brakeman",
        timeoutMinutes: settings.timeoutMinutes,
      },
    );

    return readReport(path.join(folder, REPORT), errors);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function readReport(file: string, errors: string): Report {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Report;
  } catch {
    throw new Error(`Brakeman failed: ${errors.trim().split("\n").slice(0, 3).join(" ") || "no output"}`);
  }
}
