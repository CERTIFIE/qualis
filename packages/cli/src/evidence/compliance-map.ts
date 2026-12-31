import type { ComplianceFramework } from "./compliance-framework.js";

/**
 * The points of contact between an analysis and the laws and standards on cybersecurity. Only the requirements to
 * which Qualis brings evidence are listed; the document says that the others exist. The references were checked on
 * 2026-12-30 (docs/content/compliance-evidence.md lists the pages).
 */
export class ComplianceMap {
  static readonly CHECKED_ON = "2026-12-30";

  static readonly FRAMEWORKS: readonly ComplianceFramework[] = [
    {
      name: "NIS2 Directive",
      source: "Directive (EU) 2022/2555, Article 21",
      url: "https://eur-lex.europa.eu/eli/dir/2022/2555/oj",
      appliesTo: "Essential and important entities, through the law of each Member State",
      requirements: [
        {
          id: "Art. 21(2)(e)",
          topic: "Security in the development and maintenance of systems, vulnerability handling included: the code",
          kind: "code",
        },
        {
          id: "Art. 21(2)(e)",
          topic:
            "Security in the development and maintenance of systems, vulnerability handling included: dependencies",
          kind: "dependencies",
        },
        { id: "Art. 21(2)(d)", topic: "Supply chain security", kind: "suppliers" },
      ],
    },
    {
      name: "NIS2 implementing regulation",
      source: "Implementing Regulation (EU) 2024/2690, Annex",
      url: "https://eur-lex.europa.eu/eli/reg_impl/2024/2690/oj",
      appliesTo: "The digital providers its Article 1 lists (cloud, data centre, managed services, DNS and others)",
      requirements: [
        { id: "Annex, 6.2", topic: "Secure development life cycle", kind: "code" },
        { id: "Annex, 6.5", topic: "Security testing, with recorded results", kind: "testing" },
        { id: "Annex, 6.10", topic: "Vulnerability handling, with evidence of the scans", kind: "dependencies" },
      ],
    },
    {
      name: "NIS2 in Italy: ACN baseline measures",
      source: "Legislative Decree 138/2024; ACN Determination 379907 of 19 December 2025",
      url: "https://www.acn.gov.it/portale/nis",
      appliesTo: "NIS entities in Italy",
      requirements: [
        { id: "PR.PS-06", topic: "Secure software development practices, adopted and documented", kind: "code" },
        { id: "ID.RA-01", topic: "Vulnerabilities of the assets identified and recorded", kind: "dependencies" },
        { id: "ID.RA-08", topic: "Vulnerabilities monitored and resolved without delay", kind: "dependencies" },
        { id: "ID.AM-02", topic: "Inventory of software, open source included", kind: "components" },
        { id: "GV.SC-07", topic: "Risk of the supplies assessed and documented", kind: "suppliers" },
      ],
    },
    {
      name: "Cyber Resilience Act",
      source: "Regulation (EU) 2024/2847, Annex I",
      url: "https://eur-lex.europa.eu/eli/reg/2024/2847/oj",
      appliesTo: "Manufacturers of products with digital elements; in full from 11 December 2027",
      requirements: [
        { id: "Annex I, Part I(2)(a)", topic: "No known exploitable vulnerabilities", kind: "dependencies" },
        {
          id: "Annex I, Part II(1)",
          topic: "Components documented, with a software bill of materials",
          kind: "components",
        },
        { id: "Annex I, Part II(3)", topic: "Effective and regular security tests and reviews", kind: "testing" },
      ],
    },
    {
      name: "DORA technical standards",
      source: "Delegated Regulation (EU) 2024/1774, Article 16",
      url: "https://eur-lex.europa.eu/eli/reg_del/2024/1774/oj",
      appliesTo: "Financial entities",
      requirements: [
        { id: "Art. 16(3)", topic: "Source code reviews with static and dynamic testing", kind: "testing" },
        {
          id: "Art. 16(8)",
          topic: "Open source and third-party code analysed before production",
          kind: "dependencies",
        },
      ],
    },
    {
      name: "ISO/IEC 27001:2022",
      source: "Annex A controls",
      url: "https://www.iso.org/standard/27001",
      appliesTo: "Organisations with an information security management system",
      requirements: [
        { id: "A.8.25", topic: "Secure development life cycle", kind: "code" },
        { id: "A.8.28", topic: "Secure coding", kind: "code" },
        { id: "A.8.29", topic: "Security testing in development and acceptance", kind: "testing" },
        { id: "A.8.8", topic: "Management of technical vulnerabilities", kind: "dependencies" },
        { id: "A.5.21", topic: "Information security in the ICT supply chain", kind: "suppliers" },
      ],
    },
  ];
}
