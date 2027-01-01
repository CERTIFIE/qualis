import path from "node:path";
import type { TestCase, TestStatus, TestSuite } from "@qualis/schema";
import { XmlNode } from "../coverage/index.js";
import { TestCases } from "./test-cases.js";

/** A Visual Studio test results file (TRX): one run, its results as one suite. */
export class TrxReport {
  private static readonly STATUS: Readonly<Record<string, TestStatus>> = {
    Passed: "passed",
    PassedButRunAborted: "passed",
    Failed: "failed",
    NotExecuted: "skipped",
    Inconclusive: "skipped",
    NotRunnable: "skipped",
    Disconnected: "skipped",
    Warning: "passed",
    Completed: "passed",
  };

  static parse(content: string, report: string): TestSuite[] {
    const run = XmlNode.parse(content).child("TestRun");

    if (!run.exists) {
      throw new Error("not a TRX report (missing <TestRun>)");
    }

    const cases = run
      .child("Results")
      .children("UnitTestResult")
      .map((r) => TrxReport.testCase(r));

    return [TestCases.suite(run.text("name") || path.basename(report), report, cases)];
  }

  /** Parses a TRX duration (`hh:mm:ss.fffffff`) into milliseconds; 0 when it is not one. */
  static duration(value: string): number {
    const m = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(value);

    return m ? Math.round((Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])) * 1000) : 0;
  }

  private static testCase(r: XmlNode): TestCase {
    const status = TrxReport.STATUS[r.text("outcome")] ?? "error";
    const result: TestCase = { name: r.text("testName"), status, durationMs: TrxReport.duration(r.text("duration")) };
    const message = TestCases.message(r.child("Output").child("ErrorInfo").child("Message"));

    if (message && status !== "passed") {
      result.message = message;
    }

    return result;
  }
}
