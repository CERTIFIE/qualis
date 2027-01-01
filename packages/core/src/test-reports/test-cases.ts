import type { TestCase, TestSuite } from "@qualis/schema";
import type { XmlNode } from "../coverage/index.js";

/** What JUnit and TRX reports share: durations, messages and the totals of a suite. */
export class TestCases {
  /** Longest message kept for a test: the start of a stack trace is enough to recognise it. */
  static readonly MESSAGE_LENGTH = 2000;

  /** Milliseconds of a duration in seconds (`1.25`); 0 when it is not a number. */
  static milliseconds(seconds: string): number {
    const n = Number(seconds);

    return seconds !== "" && Number.isFinite(n) ? Math.round(n * 1000) : 0;
  }

  /** The text of a failure or error element: its `message` attribute, else its text; undefined when empty. */
  static message(node: XmlNode): string | undefined {
    const text = node.child("message").text() || node.child("#text").text() || node.text();

    return text === "" ? undefined : text.slice(0, TestCases.MESSAGE_LENGTH);
  }

  /** A suite of cases with its totals; its duration is the report's when it gives one, else the sum of its cases. */
  static suite(name: string, report: string, cases: TestCase[], durationMs?: number): TestSuite {
    return {
      name,
      report,
      tests: cases.length,
      failed: cases.filter((c) => c.status === "failed").length,
      errors: cases.filter((c) => c.status === "error").length,
      skipped: cases.filter((c) => c.status === "skipped").length,
      durationMs: durationMs ?? cases.reduce((s, c) => s + c.durationMs, 0),
      cases,
    };
  }
}
