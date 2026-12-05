// Text of qualis --help.
import { VERSION } from "./common.js";

export const HELP = `qualis ${VERSION} – static code analysis with an open report format

Usage:
  qualis analyze [dir]       Analyse a project and evaluate the quality gate
  qualis rules [dir]         List the rules of the configured plugins
  qualis init [dir]          Create a qualis.config.json with the defaults
  qualis validate [path]     Validate a report against the published JSON Schema
  qualis result [path]       Print the result of the latest analysis from its report
  qualis ui [dir]            Start the web UI and import dir (needs the qualis-ui package)

Options for analyze:
      --as <layout>          project: one report for the whole folder; solution: one
                             report per project found in it (default: as configured,
                             otherwise asked when the folder contains several projects)
      --projects <globs>     Solution projects, comma-separated (implies --as solution)
  -c, --config <file>        Configuration file (default: qualis.config.json in dir)
  -o, --output <dir>         Output directory (default: .qualis)
  -f, --format <list>        Comma-separated output formats: json, sarif (default: json)
      --new-code <ref>       Git reference new code is compared with (default: auto)
      --no-new-code          Disable new-code detection
      --coverage <glob>      Coverage report (LCOV, Cobertura, OpenCover, JaCoCo, Clover or Go); repeatable
      --tests <glob>         Test report (JUnit XML or TRX); repeatable
      --trust                Trust the analysed project: run the tests.run commands of
                             its configuration and load the plugins it provides
                             (also QUALIS_TRUST=1; on a terminal qualis asks instead)
      --run-tests <command>  Shell command run before the analysis, replaces
                             tests.run of the configuration; repeatable
      --no-run-tests         Do not run the tests.run commands
      --external <glob>      Linter report to import (SARIF or ESLint JSON); repeatable
      --include-sources      Embed file contents in the report (for viewers)
      --no-dependencies      Do not check the dependencies for known vulnerabilities
      --offline              Check the dependencies with the advisory cache only (no network)
      --history <n>          Analyses kept in <output>/history (default: 20, 0 = off)
      --issues               Print every issue
      --no-fail              Exit with 0 even when the quality gate fails
      --strict               Quality gate conditions without data fail the gate
                             (qualityGate.onNoData: "fail"). The default in CI
                             (CI set) when the configuration sets no onNoData
      --no-strict            Conditions without data only warn, also in CI
      --strict-plugins       Validate in-process plugin results against the schema
  -q, --quiet                Print only errors, security warnings, files not
                             analysed and gate conditions without data
  -v, --verbose              Print progress and plugin logs

Options for init:
      --as <layout>, --projects <globs>   Answer the project/solution question

Options for rules:
      --json                 Print rule definitions as JSON
      --trust                Load the plugins the project provides (as for analyze)

Options for validate:
  [path] is a report file or a folder (default: the current folder). In a folder
  qualis looks for report.json, then for <output>/report.json, where <output> is
  output.dir of the folder's configuration (default: .qualis). The root of a
  solution (with <output>/solution.json) validates solution.json and every
  project's report.
  -c, --config <file>        Configuration file (default: qualis.config.json in the folder)

Options for result (finds the report like validate; on a solution root, the
solution summary from every project's latest report):
  -c, --config <file>        Configuration file (default: qualis.config.json in the folder)
      --issues               Print every issue
      --json                 Print the quality gate and measures as JSON
      --no-fail              Exit with 0 even when the quality gate failed

Exit codes: 0 gate passed, 1 gate failed, 2 error.
`;
