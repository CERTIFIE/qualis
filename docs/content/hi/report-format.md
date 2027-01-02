---
title: रिपोर्ट फ़ॉर्मैट
description: report.json की संरचना, JSON Schema के रूप में प्रकाशित, ताकि कोई भी व्यूअर बना सके।
source: eadadfd6690f92f7
---
`report.json` विश्लेषक और उसके परिणाम दिखाने वाले टूल के बीच का एकमात्र इंटरफ़ेस है। विश्लेषक इसे प्रोजेक्ट के `.qualis/` फ़ोल्डर में लिखता है, और हर हालिया विश्लेषण की कॉपी `.qualis/history/` में रखता है। इसका वर्णन [report.schema.json](schemas/report.schema.json) (JSON Schema 2020-12) में है और संस्करण `schemaVersion` में (अभी `1.2.0`): छोटे संस्करणों में फ़ील्ड जुड़ सकते हैं, कभी हटाए या बदले नहीं जाते। TypeScript टाइप `@qualis/schema` से निर्यात होते हैं, और `qualis validate` किसी भी फ़ाइल को जाँचता है।

सभी पथ प्रोजेक्ट के रूट के सापेक्ष हैं और सामान्य स्लैश इस्तेमाल करते हैं। पंक्तियाँ और कॉलम 1 से शुरू होते हैं, कॉलम UTF-16 कोड यूनिट हैं और `endColumn` शामिल नहीं होता, जैसे SARIF में।

## शीर्ष स्तर

| फ़ील्ड | सामग्री |
|---|---|
| `schemaVersion` | रिपोर्ट फ़ॉर्मैट का संस्करण। |
| `tool` | Qualis का संस्करण और इस्तेमाल हुए प्लगइन (id, संस्करण, ट्रांसपोर्ट, भाषाएँ)। |
| `project` | `key` और `name`; `tags`: प्रोजेक्ट किससे बना है (`frontend`, `backend`, `api`, `database`), और `tagFiles`: हर टैग को दिखाने वाली फ़ाइल। |
| `analysis` | id, शुरू और समाप्त होने का समय, अवधि, git संशोधन और ब्रांच, नए कोड का संदर्भ और मर्ज बेस; नया कोड न हो तो `newCodeStatus` कारण बताता है (`disabled`, `reference-branch` या `unavailable`, एक संदेश के साथ); `parameters`: वे सेटिंग जिनसे रेटिंग, दोहराव और कवरेज निकाले गए (प्रति पंक्ति विकास लागत, रखरखाव की सीमाएँ, दोहराव की सीमाएँ, कवरेज रिपोर्ट में न होने वाली फ़ाइलें कैसे गिनी जाती हैं, और निर्भरता जाँच की सेटिंग); `phases`: हर चरण में लगा समय (`commands`, `vcs`, `plugins`, `files`, `external issues`, `duplication`, `coverage`, `tests`, `dependencies`, `measures`), यह देखने के लिए कि धीमे विश्लेषण का समय कहाँ जाता है। |
| `qualityGate` | नाम, `passed` या `failed`, और हर शर्त अपने वास्तविक मान और स्थिति के साथ; बिना डेटा वाली शर्त में `reason` और लागू हुई `onNoData` नीति भी होती है। |
| `measures.overall` | प्रोजेक्ट के माप (नीचे देखें)। |
| `measures.newCode` | नए कोड के माप, या संदर्भ न हो तो `null`। |
| `files` | हर विश्लेषित फ़ाइल की एक प्रविष्टि। |
| `issues` | हर समस्या। |
| `rules` | चालू नियम, अपने पूरे दस्तावेज़, लागू गंभीरता और पैरामीटर के साथ। आयातित रिपोर्ट के नियमों में `plugin: "external"` और एक `external` ऑब्जेक्ट (`tool`, `ruleId`, `helpUri`) होता है। |
| `duplications` | दोहराव के समूह और वे जगहें जहाँ वे मिलते हैं। |
| `tests` | आयातित टेस्ट सूट, या `null`। |
| `coverageReports` | पढ़ी गई कवरेज रिपोर्ट। |
| `externalIssueReports` | पढ़ी गई बाहरी समस्याओं की रिपोर्ट, अगर हों। |
| `environment` | प्रोडक्शन कोड को जिन [एनवायरनमेंट वेरिएबल](environment-variables.html) की ज़रूरत है: `variables` (`name`, `hasDefault`, `isNew` और `references`, हर एक में `path` और `line`) और `unnamedReads`, वे जगहें जो नाम लिखे बिना एनवायरनमेंट पढ़ती हैं। मान कभी नहीं। पुराने संस्करणों की रिपोर्ट में नहीं होता। |
| `diagnostics` | विश्लेषण की चेतावनियाँ और गड़बड़ियाँ (पार्स न हो सकी फ़ाइलें, अज्ञात नियम, मेल न खाते कवरेज पथ…)। |
| `fingerprint` | रिपोर्ट के बाकी हिस्से का SHA-256 (नीचे देखें)। पुराने संस्करणों की रिपोर्ट में नहीं होता। |

## फ़िंगरप्रिंट

`fingerprint.value` रिपोर्ट के डेटा की पहचान है: एक भी मान बदले, तो यह मेल नहीं खाता। इसे निकालने के लिए `fingerprint` फ़ील्ड हटाएँ, बाकी को कैनोनिकल JSON ([RFC 8785](https://www.rfc-editor.org/rfc/rfc8785): बिना खाली जगह, कुंजियाँ क्रम में) के रूप में लिखें और उसके UTF-8 टेक्स्ट का SHA-256 लें। फ़ाइल को फिर से फ़ॉर्मैट करने से यह नहीं बदलता।

यह बताता है कि डेटा वही है, यह नहीं कि उसे किसने या कब बनाया। रिपोर्ट बदलने वाला उसमें नया फ़िंगरप्रिंट भी लिख सकता है, इसलिए इसकी तुलना कहीं और रखी कॉपी से करें: `qualis validate report.json --fingerprint <sha256>`।

`analysis.vcs.history` विश्लेषित रिविज़न तक पहुँचने वाले कमिट गिनता है (मर्ज के बिना `commits`, `authors`, `authorDays`, `firstDay`, `lastDay`)। इसमें कोई नाम या पता नहीं होता, और अधूरे क्लोन (shallow) में यह नहीं होता।

## माप

`measures.overall` में आकार (`files`, `lines`, `ncloc`, `commentLines`, `commentLinesDensity`, `functions`, `classes`, `statements`), जटिलता (`complexity`, `cognitiveComplexity`, `complexityDensity`), `functionStats` (औसत, अधिकतम, जटिलता और रखरखाव के वितरण), `halstead` (वॉल्यूम, मेहनत, अनुमानित बग), `hotspots`, गंभीरता और प्रकार के अनुसार `issues` की संख्या, `ratings`, `technicalDebtMinutes`, `debtRatio`, `duplication`, `coverage` और `tests` होते हैं। `measures.newCode` में वह हिस्सा होता है जो बदली हुई पंक्तियों के लिए मायने रखता है।

## फ़ाइलें

```json title="files[n]"
{
  "path": "src/orders/service.ts",
  "language": "typescript",
  "plugin": "typescript",
  "measures": { "lines": 120, "ncloc": 96, "complexity": 18, "cognitiveComplexity": 11, "issues": 2, "duplicatedLines": 0, "maintainabilityIndex": 41, "...": "…" },
  "functions": [
    { "name": "OrderService.place", "kind": "method", "range": { "startLine": 12, "startColumn": 3, "endLine": 40, "endColumn": 4 },
      "ncloc": 25, "parameters": 2, "complexity": 7, "cognitiveComplexity": 9, "maxNestingDepth": 3, "maintainabilityIndex": 48, "halstead": { "volume": 812.4, "...": "…" } }
  ],
  "newLines": [14, 15, 22],
  "coverage": { "coveredLines": [12, 13], "uncoveredLines": [22], "partialLines": [{ "line": 15, "covered": 1, "total": 2 }] }
}
```

`newLines` तभी होता है जब नए कोड का संदर्भ हो; `coverage` तभी जब कोई रिपोर्ट फ़ाइल को कवर करे; `source` केवल `--include-sources` के साथ। `sha256` विश्लेषित सामग्री का SHA-256 है (UTF-8, बिना byte order mark): प्रोजेक्ट फ़ोल्डर से फ़ाइल पढ़ने वाला व्यूअर इसकी तुलना करके जानता है कि विश्लेषण के बाद फ़ाइल बदली या नहीं।

## समस्याएँ

```json title="issues[n]"
{
  "id": "4f1c2a9e0b7d36e85a12",
  "ruleId": "typescript:no-sql-injection",
  "type": "vulnerability",
  "characteristic": "security",
  "severity": "critical",
  "message": "Pass this value as a query parameter instead of inserting it into the SQL text.",
  "path": "src/orders/repository.ts",
  "range": { "startLine": 31, "startColumn": 22, "endLine": 31, "endColumn": 70 },
  "effortMinutes": 30,
  "tags": ["injection", "sql", "cwe-89"],
  "isNew": true
}
```

`id` ऐसा फ़िंगरप्रिंट है जो पंक्तियाँ खिसकने पर भी वही रहता है ([नया कोड](new-code.html#stable-issues) देखें)। `ruleId` जिस नियम को बताता है वह `rules` में है, अपने विवरण, तर्क, उदाहरण और संदर्भों के साथ, इसलिए व्यूअर दूसरे स्रोतों के बिना हर समस्या समझा सकता है।

## SARIF

`--format sarif` के साथ Qualis नियमों और समस्याओं वाली `report.sarif` (SARIF 2.1.0) भी लिखता है, GitHub कोड स्कैनिंग, Azure DevOps और एडिटर के लिए। SARIF में माप, रेटिंग या क्वालिटी गेट नहीं होते: उनके लिए `report.json` इस्तेमाल करें।

## दूसरे स्कीमा

| स्कीमा | क्या बताता है |
|---|---|
| [report.schema.json](schemas/report.schema.json) | विश्लेषण की रिपोर्ट। |
| [config.schema.json](schemas/config.schema.json) | `qualis.config.json`. |
| [plugin-manifest.schema.json](schemas/plugin-manifest.schema.json) | प्लगइन क्या घोषित करता है: भाषाएँ और नियम। |
| [file-analysis.schema.json](schemas/file-analysis.schema.json) | प्लगइन हर फ़ाइल के लिए क्या लौटाता है। |
| [plugin-protocol.schema.json](schemas/plugin-protocol.schema.json) | stdio प्रोटोकॉल के अनुरोधों के पैरामीटर। |
| [common.schema.json](schemas/common.schema.json) | साझा परिभाषाएँ। |
