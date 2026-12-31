import path from "node:path";
import type { TestCase, TestStatus, TestSuite } from "@qualis/schema";
import { XmlNode } from "../coverage/index.js";
import { PosixPaths } from "../posix-paths.js";
import { TestCases } from "./test-cases.js";

/** A JUnit XML report: a `<testsuites>` or a single `<testsuite>` root, suites possibly nested. */
export class JunitReport {
  private readonly suites: TestSuite[] = [];

  private constructor(
    private readonly report: string,
    private readonly baseDir: string | undefined,
  ) {}

  /** The suites of a report; `report` names it in the suites, `baseDir` makes test file paths relative. */
  static parse(content: string, report: string, baseDir?: string): TestSuite[] {
    const document = XmlNode.parse(content);
    const parser = new JunitReport(report, baseDir);
    const suites = document.child("testsuites");

    if (suites.exists) {
      parser.looseCases(suites);
      parser.collect(suites);
    } else if (document.child("testsuite").exists) {
      parser.collect(document);
    } else {
      throw new Error("not a JUnit report (missing <testsuites> or <testsuite>)");
    }

    return parser.suites;
  }

  /** A test case: failed, error or skipped by its child element, passed otherwise. */
  private static testCase(tc: XmlNode): TestCase {
    const outcome = JunitReport.outcome(tc);
    const result: TestCase = {
      name: tc.text("name"),
      status: outcome.status,
      durationMs: TestCases.milliseconds(tc.text("time")),
    };
    const className = tc.text("classname");

    if (className) {
      result.className = className;
    }

    if (outcome.message) {
      result.message = outcome.message;
    }

    return result;
  }

  private static outcome(tc: XmlNode): { status: TestStatus; message?: string | undefined } {
    for (const [element, status] of [
      ["failure", "failed"],
      ["error", "error"],
    ] as const) {
      if (tc.child(element).exists) {
        return { status, message: TestCases.message(tc.child(element)) };
      }
    }

    return { status: tc.child("skipped").exists ? "skipped" : "passed" };
  }

  /** The suites of a node and, recursively, the suites nested in them (several JUnit producers nest them). */
  private collect(node: XmlNode): void {
    for (const suite of node.children("testsuite")) {
      const cases = suite.children("testcase").map((tc) => JunitReport.testCase(tc));
      const time = suite.text("time");

      if (cases.length > 0) {
        this.suites.push(
          TestCases.suite(
            suite.text("name"),
            this.report,
            cases,
            time === "" ? undefined : TestCases.milliseconds(time),
          ),
        );
      }

      this.collect(suite);
    }
  }

  /**
   * Test cases written straight under `<testsuites>`, as Node's test runner does for top-level tests
   * (`--test-reporter=junit`): one suite per test file (its `file` attribute, relative to `baseDir` when inside it).
   */
  private looseCases(root: XmlNode): void {
    const byFile = new Map<string, TestCase[]>();

    for (const tc of root.children("testcase")) {
      const name = this.fileOf(tc.text("file"));

      byFile.set(name, [...(byFile.get(name) ?? []), JunitReport.testCase(tc)]);
    }

    for (const [name, cases] of byFile) {
      this.suites.push(TestCases.suite(name, this.report, cases));
    }
  }

  /** The suite name of a test file: relative to `baseDir` when inside it, the report's name without a file. */
  private fileOf(file: string): string {
    if (!file) {
      return path.basename(this.report);
    }

    if (this.baseDir && path.isAbsolute(file)) {
      const rel = path.relative(this.baseDir, file);

      if (!rel.startsWith("..") && !path.isAbsolute(rel)) {
        return PosixPaths.toPosix(rel);
      }
    }

    return PosixPaths.toPosix(file);
  }
}
