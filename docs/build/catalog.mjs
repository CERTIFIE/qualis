// Rules of the bundled plugins and the labels used on the rule pages.
import { loadPlugin } from "@qualis/core";
import createTypeScriptPlugin from "@qualis/plugin-typescript";
import createCSharpPlugin from "@qualis/plugin-csharp";
import createEslintPack from "@qualis/plugin-eslint";
import { DOCS } from "./settings.mjs";

/** The Roslyn rule pack runs as a .NET process: read its manifest through the host. */
async function roslynManifest() {
  const handle = await loadPlugin("@qualis/plugin-roslyn", { baseDir: DOCS, resolveFrom: [DOCS], log: { log: () => undefined } });

  try {
    if (handle.manifest.rules.length === 0) {
      console.warn("Roslyn rule pack unavailable (.NET 10 or the helper build is missing): its rules are not documented.");

      return undefined;
    }

    return handle.manifest;
  } finally {
    await handle.dispose();
  }
}

export const plugins = [createTypeScriptPlugin(), await createCSharpPlugin(), createEslintPack(), await roslynManifest()].filter(Boolean);

export const allRules = plugins.flatMap((p) => p.rules.map((rule) => ({ ...rule, plugin: p })));

export const ruleUrl = (rule) => `rules/${rule.plugin.id}/${rule.id.split(":")[1]}.html`;

export const SCOPE_LABEL = { main: "Production code", test: "Test code", all: "Production and test code" };

export const TYPE_LABEL = {
  vulnerability: "Vulnerability",
  "security-hotspot": "Security hotspot",
  bug: "Bug",
  "code-smell": "Code smell",
};

export const TYPE_GROUP = {
  vulnerability: "Security: vulnerabilities",
  "security-hotspot": "Security: hotspots to review",
  bug: "Reliability: bugs",
  "code-smell": "Maintainability: code smells",
};

export const TYPE_ORDER = ["vulnerability", "security-hotspot", "bug", "code-smell"];

export const SEVERITY_ORDER = ["blocker", "critical", "major", "minor", "info"];

export const TYPE_COLOR = {
  vulnerability: "text-danger border-danger/50",
  "security-hotspot": "text-warning border-warning/50",
  bug: "text-accent border-accent/50",
  "code-smell": "",
};

/** Sources of metrics, formats and models (rules carry their own references). */
export const METHOD_SOURCES = [
  { publisher: "NIST", id: "SP 500-235", title: "Structured Testing: A Testing Methodology Using the Cyclomatic Complexity Metric", url: "https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication500-235.pdf", topic: "Cyclomatic complexity" },
  { publisher: "IEEE", title: "T. J. McCabe, A Complexity Measure (1976)", url: "https://doi.org/10.1109/TSE.1976.233837", topic: "Cyclomatic complexity" },
  { publisher: "Carnegie Mellon SEI", id: "CMU/SEI-97-HB-001", title: "C4 Software Technology Reference Guide (cyclomatic complexity, pp. 145-147; Halstead, p. 209)", url: "https://www.sei.cmu.edu/documents/1625/1997_002_001_16523.pdf", topic: "Complexity bands, Halstead" },
  { publisher: "IBM", title: "Halstead Complexity Report (IBM ADDI documentation)", url: "https://www.ibm.com/docs/en/addi/6.1.4?topic=reports-halstead-complexity-report", topic: "Halstead time and bugs" },
  { publisher: "Microsoft Learn", title: "Code metrics - Maintainability index range and meaning", url: "https://learn.microsoft.com/en-us/visualstudio/code-quality/code-metrics-maintainability-index-range-and-meaning", topic: "Maintainability index" },
  { publisher: "Microsoft Learn", title: "How code metrics help identify risks", url: "https://learn.microsoft.com/en-us/visualstudio/code-quality/code-metrics-values", topic: "Code metrics" },
  { publisher: "SonarSource", title: "G. A. Campbell, Cognitive Complexity (white paper)", url: "https://www.sonarsource.com/resources/cognitive-complexity/", topic: "Cognitive complexity" },
  { publisher: "ACM", title: "G. A. Campbell, Cognitive complexity: an overview and evaluation (TechDebt '18)", url: "https://doi.org/10.1145/3194164.3194186", topic: "Cognitive complexity" },
  { publisher: "Queen's University", id: "TR 2007-541", title: "C. K. Roy, J. R. Cordy, A Survey on Software Clone Detection Research", url: "https://research.cs.queensu.ca/TechReports/Reports/2007-541.pdf", topic: "Duplications" },
  { publisher: "IEEE", title: "J.-L. Letouzey, I. Ilkiewicz, Managing Technical Debt with the SQALE Method (IEEE Software, 2012)", url: "https://doi.org/10.1109/MS.2012.129", topic: "Technical debt" },
  { publisher: "ISO", id: "ISO/IEC 25010:2023", title: "Product quality model", url: "https://www.iso.org/standard/78176.html", topic: "Quality characteristics" },
  { publisher: "OMG", id: "ASCQM 1.1 / ISO/IEC 5055", title: "Automated Source Code Quality Measures", url: "https://www.omg.org/spec/ASCQM/1.1/PDF", topic: "Thresholds" },
  { publisher: "OASIS", title: "Static Analysis Results Interchange Format (SARIF) 2.1.0", url: "https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html", topic: "SARIF output" },
  { publisher: "linux-test-project", title: "geninfo: LCOV tracefile format", url: "https://github.com/linux-test-project/lcov/blob/master/docs/man/geninfo.rst", topic: "Coverage import" },
  { publisher: "Cobertura", title: "coverage-04.dtd", url: "https://github.com/cobertura/cobertura/blob/master/cobertura/src/site/htdocs/xml/coverage-04.dtd", topic: "Coverage import" },
  { publisher: "OpenCover", title: "OpenCover (XML coverage format)", url: "https://github.com/OpenCover/opencover", topic: "Coverage import" },
  { publisher: "JaCoCo", title: "report.dtd (XML report format)", url: "https://www.jacoco.org/jacoco/trunk/coverage/report.dtd", topic: "Coverage import" },
  { publisher: "JaCoCo", title: "Coverage Counter (instructions, branches, lines)", url: "https://www.jacoco.org/jacoco/trunk/doc/counters.html", topic: "Coverage import" },
  { publisher: "The Go Authors", title: "cmd/cover: coverage profile format", url: "https://pkg.go.dev/golang.org/x/tools/cover", topic: "Coverage import" },
  { publisher: "The Go Authors", title: "Go Modules Reference: go.mod files", url: "https://go.dev/ref/mod#go-mod-file", topic: "Coverage import" },
  { publisher: "OpenClover", title: "XML report format (XMLReporter)", url: "https://github.com/openclover/clover/blob/master/clover-core/src/main/java/org/openclover/core/reporters/xml/XMLReporter.java", topic: "Coverage import" },
  { publisher: "Istanbul", title: "istanbul-reports: clover reporter", url: "https://github.com/istanbuljs/istanbuljs/blob/main/packages/istanbul-reports/lib/clover/index.js", topic: "Coverage import" },
  { publisher: "coverlet", title: "coverlet VSTest integration: output formats (cobertura, opencover, lcov)", url: "https://github.com/coverlet-coverage/coverlet/blob/master/Documentation/VSTestIntegration.md", topic: "Coverage import" },
  { publisher: "Microsoft", title: "VSTest: reporting test results (TRX)", url: "https://github.com/microsoft/vstest/blob/main/docs/report.md", topic: "Test import" },
  { publisher: "JSON Schema", title: "JSON Schema 2020-12", url: "https://json-schema.org/draft/2020-12/schema", topic: "Report format" },
  { publisher: "JSON-RPC", title: "JSON-RPC 2.0 Specification", url: "https://www.jsonrpc.org/specification", topic: "Plugin protocol" },
];
