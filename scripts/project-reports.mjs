// The coverage and test reports of each project, taken from those of the whole repository: a solution analysis
// (`pnpm qualis analyze --as solution`) reads the reports inside each project's folder.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { packageFolders } from "./release/workspace.mjs";

const COVERAGE = "coverage/lcov.info";
const TESTS = "reports/junit.xml";
const RECORD_END = "end_of_record\n";
const SUITE_END = "</testsuite>\n";

/**
 * The records of an LCOV report about the files of a folder, with their paths from that folder.
 *
 * @param {string} lcov
 * @param {string} folder
 */
export function coverageOf(lcov, folder) {
  const source = `SF:${folder}/`;

  return lcov
    .replaceAll("\r\n", "\n")
    .split(RECORD_END)
    .map((record) => record.replace(/^SF:.*$/m, (line) => line.replaceAll("\\", "/")))
    .filter((record) => record.includes(source))
    .map((record) => record.replace(source, "SF:") + RECORD_END)
    .join("");
}

/**
 * The test suites of a JUnit report whose test file is in a folder: a report of their own, "" without suites.
 *
 * @param {string} junit
 * @param {string} folder
 */
export function testsOf(junit, folder) {
  const start = `<testsuite name="${folder}/`;
  const suites = junit
    .split(SUITE_END)
    .filter((part) => part.includes(start))
    .map((part) => part.slice(part.indexOf(start)) + SUITE_END);

  return suites.length === 0
    ? ""
    : `<?xml version="1.0" encoding="UTF-8" ?>\n<testsuites>\n${suites.join("")}</testsuites>\n`;
}

/**
 * Writes the reports of every project; a project the reports say nothing about gets none, and loses those of an earlier
 * run. Returns the folders that got a report.
 *
 * @param {string} root
 */
export function writeProjectReports(root) {
  const lcov = readFileSync(path.join(root, COVERAGE), "utf8");
  const junit = readFileSync(path.join(root, TESTS), "utf8");
  const folders = [...packageFolders(root), "docs"].filter((folder) => existsSync(path.join(root, folder)));

  return folders.filter((folder) => {
    const name = folder.replaceAll("\\", "/");
    const written = [
      writeReport(path.join(root, folder, COVERAGE), coverageOf(lcov, name)),
      writeReport(path.join(root, folder, TESTS), testsOf(junit, name)),
    ];

    return written.includes(true);
  });
}

/**
 * @param {string} file
 * @param {string} content
 */
function writeReport(file, content) {
  if (content === "") {
    rmSync(file, { force: true });

    return false;
  }

  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content);

  return true;
}
