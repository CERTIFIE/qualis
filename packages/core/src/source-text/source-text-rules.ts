import type { PluginManifest, RuleDefinition } from "@qualis/schema";
import { CoreVersion } from "../core-version.js";

/**
 * The rules on the characters of the files. They come from the core and not from a plugin, because they apply to every
 * text file, whatever its language; the `rules` settings apply to them as to the rules of a plugin.
 */
export class SourceTextRules {
  static readonly PLUGIN_ID = "source-text";

  private static readonly BIDIRECTIONAL: RuleDefinition = {
    id: "source-text:bidirectional-characters",
    name: "Invisible characters should not change the order of the code",
    languages: ["text"],
    type: "security-hotspot",
    severity: "critical",
    tags: ["unicode", "supply-chain", "cve-2021-42574"],
    enabledByDefault: true,
    effortMinutes: 10,
    scope: "all",
    description:
      "Reports the bidirectional control characters of Unicode in any text file: embeddings and overrides (U+202A to U+202E) and isolates (U+2066 to U+2069). One issue for each line names the characters it has.",
    rationale:
      'These characters are invisible and tell editors and review tools to show the text in another order, while the compiler reads it in the order of the file. Code can then look like a comment or a string, and the other way round, so that a reviewer approves something different from what runs: the attack known as "Trojan Source" (CVE-2021-42574).',
    exceptions:
      "The directional marks (U+200E, U+200F and U+061C) are ignored, because they do not reorder other characters. A text in Arabic or Hebrew can need the characters: in code write them as escape sequences (`\\u2067`), and list the files of translations in the `exclude` of this rule.",
    noncompliantExample: 'const label = "[U+202E]text"; // [U+202E] stands for the invisible character',
    compliantExample: 'const label = "\\u202Etext";',
    references: [
      {
        publisher: "NIST",
        id: "CVE-2021-42574",
        title: "Bidirectional algorithm of Unicode: source code shown in a different order",
        url: "https://nvd.nist.gov/vuln/detail/CVE-2021-42574",
      },
      {
        publisher: "Unicode Consortium",
        id: "UAX #9",
        title: "Unicode Bidirectional Algorithm",
        url: "https://www.unicode.org/reports/tr9/",
      },
      {
        publisher: "Unicode Consortium",
        id: "UTS #55",
        title: "Unicode Source Code Handling",
        url: "https://www.unicode.org/reports/tr55/",
      },
      {
        publisher: "University of Cambridge",
        id: "Boucher and Anderson 2021",
        title: "Trojan Source: Invisible Vulnerabilities",
        url: "https://trojansource.codes/trojan-source.pdf",
      },
    ],
  };

  /** The rules in the form of the manifest of a plugin. */
  static readonly MANIFEST: PluginManifest = {
    apiVersion: 1,
    id: SourceTextRules.PLUGIN_ID,
    kind: "rule-pack",
    name: "Text of the files",
    description: "Looks for invisible characters that change how the files are read, whatever their language.",
    version: CoreVersion.VALUE,
    languages: [{ id: "text", name: "Text", extensions: [] }],
    rules: [SourceTextRules.BIDIRECTIONAL],
  };
}
