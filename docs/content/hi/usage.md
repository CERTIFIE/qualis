---
title: रिपॉज़िटरी का विश्लेषण करें
description: रिपॉज़िटरी तैयार करें, qualis analyze चलाएँ, और टर्मिनल तथा .qualis फ़ोल्डर में परिणाम पढ़ें।
source: 2b5c5e9d44dca54e
---
यह पेज रिपॉज़िटरी को पहले विश्लेषण से लेकर काम में आने वाले परिणामों तक ले जाता है। सभी विकल्प [कमांड लाइन](cli.html) में दिए गए हैं।

## रिपॉज़िटरी तैयार करें

Qualis बिना कॉन्फ़िगरेशन के काम करता है: यह फ़ाइल एक्सटेंशन से भाषाएँ पहचानता है और git द्वारा अनदेखी की गई फ़ाइलें छोड़ देता है। फिर भी रिपॉज़िटरी के रूट में एक बार एक छोटा कदम उठाना अच्छा रहता है: एक कॉन्फ़िगरेशन फ़ाइल बनाएँ, ताकि बाद में क्वालिटी गेट, विश्लेषित फ़ाइलें, नियम या [प्लगइन](add-plugins.html) बदल सकें:

```bash
qualis init
```

यह `qualis.config.json` लिखता है, जिसमें डिफ़ॉल्ट क्वालिटी गेट, कवरेज और टेस्ट रिपोर्ट की सामान्य जगहें और SARIF आउटपुट होते हैं, और किसी मौजूदा फ़ाइल को कभी अधिलेखित नहीं करता। git रिपॉज़िटरी में यह परिणामों का फ़ोल्डर `.qualis/` भी `.gitignore` में जोड़ता है, क्योंकि हर विश्लेषण उसे फिर से लिखता है। अगर आप `qualis init` इस्तेमाल नहीं करते, तो यह पंक्ति खुद जोड़ें। हर सेटिंग का विवरण [कॉन्फ़िगरेशन](configuration.html) में है।

अगर Qualis प्रोजेक्ट की [डेवलपमेंट निर्भरता](installation.html#or-add-it-to-a-project) है, तो एक स्क्रिप्ट भी जोड़ें:

```json title="package.json"
{
  "scripts": {
    "analyze": "qualis analyze"
  }
}
```

विकल्प स्क्रिप्ट के बाद जोड़े जाते हैं: `pnpm analyze --issues`, या npm के साथ `npm run analyze -- --issues`।

## विश्लेषण चलाएँ

रिपॉज़िटरी के रूट में `qualis analyze` चलाएँ, या फ़ोल्डर बताएँ:

```bash
cd ~/projects/my-app
qualis analyze
```

Qualis फ़ाइल एक्सटेंशन से भाषाएँ पहचानता है (साथ आए प्लगइन के साथ TypeScript, JavaScript, C# और Ruby), git द्वारा अनदेखी की गई फ़ाइलें छोड़ता है और बाकी का विश्लेषण करता है। पहली बार चलाने के लिए किसी कॉन्फ़िगरेशन की ज़रूरत नहीं।

## सारांश पढ़ें

कमांड पहले क्वालिटी गेट दिखाता है, फिर रेटिंग, कवरेज, दोहराव और जटिलता:

```text title="Terminal"
my-app  1 files, 12 lines of code, 813 ms

Quality gate "Qualis default": PASSED
  – issues (new code) = no data  fails when > 0
  – coverage (new code) = no data  fails when < 80
  ✓ failedFiles (overall) = 0  fails when > 0

Overall code
  Security        D  1 vulnerabilities
  Reliability     C  1 bugs
  Maintainability A  0 code smells, debt 0min (0%)
  Coverage        –  no coverage report
  Duplications     0.0%  0 blocks, 0 lines

Complexity
  Cyclomatic      5 total, 2.5 avg/function, max 4
  Cognitive       7 total, 3.5 avg/function, max 7
  Most complex functions:
      4  total  src/app.ts:1

Report: .qualis/report.json
Report: .qualis/history/20261105T204734603Z.json
```

- गेट की शर्त पास होने पर **✓**, फ़ेल होने पर **✗** और डेटा न होने पर **–** दिखाती है। डिफ़ॉल्ट ब्रांच पर, जहाँ कुछ नया नहीं होता, या git के बिना, नए कोड की शर्तों के लिए डेटा नहीं होता; [नया कोड](new-code.html) देखें।
- रेटिंग A (सबसे अच्छी) से E तक होती है। इनकी गणना कैसे होती है, यह [रेटिंग और तकनीकी ऋण](ratings.html) में समझाया गया है।
- आख़िरी सूची उन [एनवायरनमेंट वेरिएबल](environment-variables.html) की है जिन्हें कोड पढ़ता है, नए कोड के जोड़े हुए वेरिएबल के साथ: डिप्लॉय करने से पहले पक्का करें कि सबका मान सेट हो।
- एग्ज़िट कोड स्क्रिप्ट को नतीजा बताता है: `0` गेट पास, `1` गेट फ़ेल, `2` विश्लेषण नहीं चल सका।

## समस्याएँ देखें

हर समस्या को एक पंक्ति में उसकी जगह, गंभीरता, संदेश और नियम के साथ दिखाने के लिए `--issues` जोड़ें:

```bash
qualis analyze --issues
```

```text title="Terminal"
src/app.ts:11:18  critical Do not hard-code the value of "password"; load it from the environment or a secret store.  typescript:no-hardcoded-credentials
src/app.ts:12:32  major    Await this promise or handle its rejection with .catch().  typescript:no-floating-promises
```

हर नियम, अपने आधिकारिक स्रोत के साथ, [नियम](rules/index.html) में दर्ज है। अपने प्रोजेक्ट में चालू नियम देखने के लिए `qualis rules` चलाएँ। किसी समस्या को वहीं दबाने या किसी नियम को बंद करने के लिए [कॉन्फ़िगरेशन](configuration.html) देखें।

## .qualis में परिणाम

हर विश्लेषण रिपॉज़िटरी के `.qualis/` फ़ोल्डर में लिखता है:

| फ़ाइल | सामग्री |
|---|---|
| `.qualis/report.json` | नवीनतम विश्लेषण: क्वालिटी गेट, माप, फ़ाइलें, समस्याएँ, नियम, दोहराव, टेस्ट। |
| `.qualis/history/<timestamp>.json` | हर हालिया विश्लेषण की एक कॉपी, नवीनतम सहित; सबसे नई 20 रखी जाती हैं (`--history`)। |
| `.qualis/report.sarif` | SARIF 2.1.0, जब फ़ॉर्मैट में `sarif` शामिल हो (`--format json,sarif`, या `qualis init` द्वारा लिखा गया कॉन्फ़िगरेशन)। |

इनका क्या करें:

- **अपने पेज या टूल बनाएँ।** `report.json` एक [प्रकाशित JSON Schema](report-format.html) का पालन करता है, जिसके TypeScript टाइप `@qualis/schema` में हैं; `qualis validate` किसी फ़ाइल को उससे जाँचता है।
- **Qualis UI में ब्राउज़ करें।** [Qualis UI इंस्टॉल करें](ui-install.html) और [रिपॉज़िटरी कनेक्ट करें](web-ui.html): यह हर बार खुलने पर `.qualis/` पढ़ता है, इसलिए हर नया विश्लेषण अपने आप दिखता है।
- **कोड स्कैनिंग में दिखाएँ।** `report.sarif` को GitHub या Azure DevOps पर अपलोड करें ([CI में एकीकरण](ci.html) देखें)।

## कवरेज और टेस्ट के परिणाम जोड़ें

Qualis आपके टेस्ट नहीं चलाता: यह टेस्ट रनर द्वारा लिखी गई रिपोर्ट पढ़ता है। पहले कवरेज के साथ टेस्ट चलाएँ, फिर विश्लेषण करें:

```bash tab=Node.js
npx vitest run --coverage --coverage.reporter=lcov --reporter=junit --outputFile=reports/junit.xml
qualis analyze --coverage coverage/lcov.info --tests reports/junit.xml
```

```bash tab=.NET
dotnet test --logger trx --collect "XPlat Code Coverage;Format=opencover"
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
```

कवरेज रिपोर्ट LCOV, Cobertura, OpenCover, JaCoCo, Clover या Go कवरेज प्रोफ़ाइल हो सकती है; टेस्ट रिपोर्ट JUnit XML या TRX। `--coverage` और `--tests` कई बार दिए जा सकते हैं और glob पैटर्न स्वीकार करते हैं; इन्हें बार-बार लिखने से बचने के लिए `qualis.config.json` में रखें। जो सोर्स फ़ाइलें कवरेज रिपोर्ट में नहीं हैं, वे बिना कवरेज वाली गिनी जाती हैं: [कवरेज और टेस्ट](coverage-and-tests.html) देखें।

## किसी ब्रांच से तुलना करें

फ़ीचर ब्रांच पर Qualis कोड की तुलना उस ब्रांच से करता है, जिससे वह निकली थी, और गेट की नए कोड वाली शर्तें केवल बदली गई पंक्तियों पर लागू करता है। संदर्भ अपने आप पहचाना जाता है; अगर वह आपकी चाह के अनुसार न हो, तो खुद बताएँ:

```bash
qualis analyze --new-code origin/main
```

## CI में चलाएँ

गेट फ़ेल होने पर एग्ज़िट कोड पाइपलाइन रोक देता है। GitHub या Azure DevOps की कोड स्कैनिंग में समस्याएँ दिखाने के लिए SARIF लिखें:

```bash
qualis analyze --format json,sarif
```

[CI में एकीकरण](ci.html) में GitHub Actions और Azure DevOps के लिए पूरी पाइपलाइनें हैं।
