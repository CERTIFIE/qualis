// The sources of the metrics, formats and models of Qualis, and the page that lists them with the rules' references.
import type { Reference } from "@qualis/schema";
import type { Edition } from "./edition.ts";
import type { DocRule } from "./plugins.ts";
import { markdownText, referenceTitle, ruleLink } from "./rule-markdown.ts";

/** Sources of metrics, formats and models (rules carry their own references). */
export const METHOD_SOURCES = [
  {
    publisher: "NIST",
    id: "SP 500-235",
    title: "Structured Testing: A Testing Methodology Using the Cyclomatic Complexity Metric",
    url: "https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication500-235.pdf",
    topic: "cyclomaticComplexity",
  },
  {
    publisher: "IEEE",
    title: "T. J. McCabe, A Complexity Measure (1976)",
    url: "https://doi.org/10.1109/TSE.1976.233837",
    topic: "cyclomaticComplexity",
  },
  {
    publisher: "Carnegie Mellon SEI",
    id: "CMU/SEI-97-HB-001",
    title: "C4 Software Technology Reference Guide (cyclomatic complexity, pp. 145-147; Halstead, p. 209)",
    url: "https://www.sei.cmu.edu/documents/1625/1997_002_001_16523.pdf",
    topic: "complexityBandsHalstead",
  },
  {
    publisher: "IBM",
    title: "Halstead Complexity Report (IBM ADDI documentation)",
    url: "https://www.ibm.com/docs/en/addi/6.1.4?topic=reports-halstead-complexity-report",
    topic: "halsteadTimeAndBugs",
  },
  {
    publisher: "Microsoft Learn",
    title: "Code metrics - Maintainability index range and meaning",
    url: "https://learn.microsoft.com/en-us/visualstudio/code-quality/code-metrics-maintainability-index-range-and-meaning",
    topic: "maintainabilityIndex",
  },
  {
    publisher: "Microsoft Learn",
    title: "How code metrics help identify risks",
    url: "https://learn.microsoft.com/en-us/visualstudio/code-quality/code-metrics-values",
    topic: "codeMetrics",
  },
  {
    publisher: "ACM",
    id: "TechDebt 2018",
    title: "G. A. Campbell, Cognitive Complexity: An Overview and Evaluation",
    url: "https://doi.org/10.1145/3194164.3194186",
    topic: "cognitiveComplexity",
  },
  {
    publisher: "ACM",
    title: "G. A. Campbell, Cognitive complexity: an overview and evaluation (TechDebt '18)",
    url: "https://doi.org/10.1145/3194164.3194186",
    topic: "cognitiveComplexity",
  },
  {
    publisher: "Queen's University",
    id: "TR 2007-541",
    title: "C. K. Roy, J. R. Cordy, A Survey on Software Clone Detection Research",
    url: "https://research.cs.queensu.ca/TechReports/Reports/2007-541.pdf",
    topic: "duplications",
  },
  {
    publisher: "IEEE",
    title: "J.-L. Letouzey, I. Ilkiewicz, Managing Technical Debt with the SQALE Method (IEEE Software, 2012)",
    url: "https://doi.org/10.1109/MS.2012.129",
    topic: "technicalDebt",
  },
  {
    publisher: "ISO",
    id: "ISO/IEC 25010:2023",
    title: "Product quality model",
    url: "https://www.iso.org/standard/78176.html",
    topic: "qualityCharacteristics",
  },
  {
    publisher: "OMG",
    id: "ASCQM 1.1 / ISO/IEC 5055",
    title: "Automated Source Code Quality Measures",
    url: "https://www.omg.org/spec/ASCQM/1.1/PDF",
    topic: "thresholds",
  },
  {
    publisher: "OASIS",
    title: "Static Analysis Results Interchange Format (SARIF) 2.1.0",
    url: "https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html",
    topic: "sarifOutput",
  },
  {
    publisher: "linux-test-project",
    title: "geninfo: LCOV tracefile format",
    url: "https://github.com/linux-test-project/lcov/blob/master/docs/man/geninfo.rst",
    topic: "coverageImport",
  },
  {
    publisher: "Cobertura",
    title: "coverage-04.dtd",
    url: "https://github.com/cobertura/cobertura/blob/master/cobertura/src/site/htdocs/xml/coverage-04.dtd",
    topic: "coverageImport",
  },
  {
    publisher: "OpenCover",
    title: "OpenCover (XML coverage format)",
    url: "https://github.com/OpenCover/opencover",
    topic: "coverageImport",
  },
  {
    publisher: "JaCoCo",
    title: "report.dtd (XML report format)",
    url: "https://www.jacoco.org/jacoco/trunk/coverage/report.dtd",
    topic: "coverageImport",
  },
  {
    publisher: "JaCoCo",
    title: "Coverage Counter (instructions, branches, lines)",
    url: "https://www.jacoco.org/jacoco/trunk/doc/counters.html",
    topic: "coverageImport",
  },
  {
    publisher: "The Go Authors",
    title: "cmd/cover: coverage profile format",
    url: "https://pkg.go.dev/golang.org/x/tools/cover",
    topic: "coverageImport",
  },
  {
    publisher: "The Go Authors",
    title: "Go Modules Reference: go.mod files",
    url: "https://go.dev/ref/mod#go-mod-file",
    topic: "coverageImport",
  },
  {
    publisher: "OpenClover",
    title: "XML report format (XMLReporter)",
    url: "https://github.com/openclover/clover/blob/master/clover-core/src/main/java/org/openclover/core/reporters/xml/XMLReporter.java",
    topic: "coverageImport",
  },
  {
    publisher: "Istanbul",
    title: "istanbul-reports: clover reporter",
    url: "https://github.com/istanbuljs/istanbuljs/blob/main/packages/istanbul-reports/lib/clover/index.js",
    topic: "coverageImport",
  },
  {
    publisher: "coverlet",
    title: "coverlet VSTest integration: output formats (cobertura, opencover, lcov)",
    url: "https://github.com/coverlet-coverage/coverlet/blob/master/Documentation/VSTestIntegration.md",
    topic: "coverageImport",
  },
  {
    publisher: "Microsoft",
    title: "VSTest: reporting test results (TRX)",
    url: "https://github.com/microsoft/vstest/blob/main/docs/report.md",
    topic: "testImport",
  },
  {
    publisher: "JSON Schema",
    title: "JSON Schema 2020-12",
    url: "https://json-schema.org/draft/2020-12/schema",
    topic: "reportFormat",
  },
  {
    publisher: "JSON-RPC",
    title: "JSON-RPC 2.0 Specification",
    url: "https://www.jsonrpc.org/specification",
    topic: "pluginProtocol",
  },
] as const;

/** The page that lists every source a rule cites, by publisher, with the rules that cite it. */
export function sourcesMarkdown({ t, rules }: Edition): string {
  const byUrl = new Map<string, Reference & { rules: DocRule[] }>();

  for (const rule of rules) {
    for (const ref of rule.references) {
      const key = ref.url;
      const entry = byUrl.get(key) ?? { ...ref, rules: [] };

      entry.rules.push(rule);
      byUrl.set(key, entry);
    }
  }

  const publishers = [...new Set([...byUrl.values()].map((r) => r.publisher))].sort(
    (a, b) => Number(a > b) - Number(a < b),
  );
  let md = `## ${t("sources.rules")}\n\n${t("sources.count", { pages: byUrl.size, count: rules.length })}\n`;

  for (const publisher of publishers) {
    md += `\n### ${publisher}\n\n| ${t("sources.source")} | ${t("sources.citedBy")} |\n|---|---|\n`;

    for (const ref of [...byUrl.values()]
      .filter((r) => r.publisher === publisher)
      .sort((a, b) => (a.id ?? a.title).localeCompare(b.id ?? b.title, "en", { numeric: true }))) {
      const citedBy = ref.rules.map((r) => ruleLink(r, "sources")).join(" ");

      md += `| [${markdownText(referenceTitle(ref))}](${ref.url}) | ${citedBy} |\n`;
    }
  }

  md += `\n## ${t("sources.methods")}\n\n| ${t("sources.topic")} | ${t("sources.source")} |\n|---|---|\n`;

  for (const s of METHOD_SOURCES) {
    const topic = t(`topic.${s.topic}`);

    md += `| ${topic} | [${markdownText(referenceTitle(s))}](${s.url}) (${s.publisher}) |\n`;
  }

  return md;
}
