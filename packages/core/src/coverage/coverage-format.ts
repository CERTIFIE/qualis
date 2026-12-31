import { CloverReport } from "./clover-report.js";
import { CoberturaReport } from "./cobertura-report.js";
import { GoCoverReport } from "./go-cover-report.js";
import { JacocoReport } from "./jacoco-report.js";
import { LcovReport } from "./lcov-report.js";
import { OpenCoverReport } from "./open-cover-report.js";
import type { ParsedCoverage } from "./parsed-coverage.js";

/** A format of coverage report Qualis reads. */
export type CoverageFormatName = "lcov" | "go" | "opencover" | "jacoco" | "clover" | "cobertura";

/** The formats of coverage report, recognised by their content. */
export class CoverageFormat {
  private static readonly PARSERS: Readonly<Record<CoverageFormatName, (content: string) => ParsedCoverage>> = {
    lcov: (content) => LcovReport.parse(content),
    go: (content) => GoCoverReport.parse(content),
    opencover: (content) => OpenCoverReport.parse(content),
    jacoco: (content) => JacocoReport.parse(content),
    clover: (content) => CloverReport.parse(content),
    cobertura: (content) => CoberturaReport.parse(content),
  };

  /** The format of a report, from its content. */
  static detect(content: string): CoverageFormatName {
    const text = content.trimStart();

    if (!text.startsWith("<")) {
      return /^mode:\s*(set|count|atomic)\b/.test(text) ? "go" : "lcov";
    }

    if (/<CoverageSession[\s>]/.test(text)) {
      return "opencover";
    }

    if (/<!DOCTYPE\s+report\b|<report[\s>]/.test(text) && !/<coverage[\s>]/.test(text)) {
      return "jacoco";
    }

    if (/<coverage[\s>][^]*?<project[\s>]/.test(text) && !/<packages[\s>]/.test(text)) {
      return "clover";
    }

    return "cobertura";
  }

  /** Parses a report of a format; throws when it is not one. */
  static parse(format: CoverageFormatName, content: string): ParsedCoverage {
    return CoverageFormat.PARSERS[format](content);
  }
}
