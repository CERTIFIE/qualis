---
title: कमांड लाइन
description: qualis CLI के कमांड और विकल्प।
source: 375f946a77c15dff
---
कमांड के सारांश के लिए `qualis --help` और इंस्टॉल किए गए संस्करण के लिए `qualis --version` चलाएँ। [रिपॉज़िटरी का विश्लेषण करें](usage.html) इन कमांड को एक प्रोजेक्ट पर काम करते दिखाता है।

## qualis analyze

```bash
qualis analyze [dir] [options]
```

`dir` (डिफ़ॉल्ट: मौजूदा फ़ोल्डर) के प्रोजेक्ट का विश्लेषण करता है, रिपोर्ट लिखता है और क्वालिटी गेट का मूल्यांकन करता है।

परिणाम हमेशा प्रोजेक्ट के `.qualis/` फ़ोल्डर (या `--output`) में जाते हैं: `report.json` नवीनतम विश्लेषण है, और `history/` में नवीनतम सहित हर हालिया विश्लेषण की समय-चिह्नित कॉपी रहती है। [Qualis UI](web-ui.html) इसी फ़ोल्डर को आयात करता है। `.qualis/` को प्रोजेक्ट की `.gitignore` में रखें: `qualis init` उसे जोड़ता है।

जब `dir` में कई प्रोजेक्ट हों (वर्कस्पेस, कई `.csproj`) और कॉन्फ़िगरेशन यह न बताए कि उसका विश्लेषण कैसे करना है, तो `analyze` टर्मिनल में पूछता है और CI में 2 के साथ समाप्त होता है: [एक फ़ोल्डर में कई प्रोजेक्ट](several-projects.html) देखें। सॉल्यूशन के रूप में विश्लेषण होने पर हर प्रोजेक्ट को अपना `.qualis/` और रूट को `.qualis/solution.json` मिलता है।

| विकल्प | अर्थ |
|---|---|
| `--as project\|solution` | पूरे फ़ोल्डर के लिए एक रिपोर्ट, या हर प्रोजेक्ट की एक रिपोर्ट। इस रन के लिए कॉन्फ़िगरेशन के `layout`/`solution` की जगह लेता है। |
| `--projects <globs>` | सॉल्यूशन के प्रोजेक्ट, अल्पविराम से अलग फ़ोल्डर या glob (`packages/*,!packages/docs`)। इसमें `--as solution` निहित है। |
| `-c, --config <file>` | कॉन्फ़िगरेशन फ़ाइल (डिफ़ॉल्ट: `dir` में `qualis.config.json`)। |
| `-o, --output <dir>` | आउटपुट फ़ोल्डर (डिफ़ॉल्ट: `output.dir`, `.qualis`)। |
| `-f, --format <list>` | अल्पविराम से अलग फ़ॉर्मैट: `json`, `sarif`। |
| `--new-code <ref>` | वह git संदर्भ जिससे नए कोड की तुलना होती है। |
| `--no-new-code` | नए कोड की पहचान बंद करें। |
| `--coverage <glob>` | कवरेज रिपोर्ट (LCOV, Cobertura, OpenCover, JaCoCo, Clover या Go कवरेज प्रोफ़ाइल)। कई बार दिया जा सकता है। |
| `--tests <glob>` | टेस्ट रिपोर्ट (JUnit XML या TRX)। कई बार दिया जा सकता है। |
| `--trust` | विश्लेषित प्रोजेक्ट पर भरोसा करें: उसके कॉन्फ़िगरेशन के `tests.run` कमांड चलाएँ, उसके दिए प्लगइन लोड करें (पथ से, कमांड से या प्रोजेक्ट में इंस्टॉल) और उसका चलने वाला लिंटर कॉन्फ़िगरेशन पढ़ें। `QUALIS_TRUST=1` से भी। इसके बिना, टर्मिनल पर Qualis पहले पूछता है और जवाब याद रखता है; बाकी जगह वह उन कमांड को छोड़ता है, उन प्लगइन को अस्वीकार करता है और वे नियम बंद कर देता है जिनका फ़ैसला लिंटर करता। [सुरक्षा मॉडल](security.html) देखें। |
| `--run-tests <command>` | विश्लेषण से पहले सिस्टम शेल में चलने वाला कमांड, आम तौर पर टेस्ट और कवरेज रिपोर्ट बनाने के लिए। कॉन्फ़िगरेशन के `tests.run` की जगह लेता है। कई बार दिया जा सकता है। |
| `--no-run-tests` | `tests.run` कमांड न चलाएँ। |
| `--external <glob>` | आयात की जाने वाली किसी दूसरे लिंटर या एनालाइज़र की रिपोर्ट (SARIF 2.1.0 या ESLint JSON)। कई बार दिया जा सकता है। |
| `--include-sources` | फ़ाइलों की सामग्री रिपोर्ट में डालें (केवल उन व्यूअर के लिए ज़रूरी जिनकी प्रोजेक्ट फ़ोल्डर तक पहुँच नहीं है)। |
| `--no-dependencies` | निर्भरताओं को ज्ञात सुरक्षा कमज़ोरियों के लिए न जाँचें। |
| `--offline` | निर्भरताओं को केवल एडवाइज़री कैश से जाँचें, बिना नेटवर्क अनुरोध के। |
| `--history <n>` | `<output>/history` में रखे जाने वाले विश्लेषण, नवीनतम सहित (डिफ़ॉल्ट: `output.history`, 20); `0` इतिहास बंद करता है। |
| `--issues` | सारांश से पहले हर समस्या दिखाएँ, एक पंक्ति में एक। |
| `--no-fail` | गेट फ़ेल होने पर भी 0 के साथ समाप्त हों। |
| `--strict` | क्वालिटी गेट की बिना डेटा वाली शर्तें गेट को फ़ेल करती हैं (अपनी सेटिंग के बिना हर शर्त के लिए `qualityGate.onNoData: "fail"`)। CI में इस्तेमाल करें। |
| `--strict-plugins` | उसी प्रोसेस में चलने वाले प्लगइन के परिणामों को स्कीमा से जाँचें (अलग प्रोसेस वाले प्लगइन हमेशा जाँचे जाते हैं)। |
| `-q, --quiet` | गड़बड़ियों के अलावा कुछ न दिखाएँ। |
| `-v, --verbose` | प्लगइन के लॉग और चेतावनियाँ दिखाएँ। |

उदाहरण:

```bash
qualis analyze                                   # the current folder
qualis analyze ~/projects/my-app --issues        # another folder, every issue printed
qualis analyze --format json,sarif               # also write .qualis/report.sarif
qualis analyze --coverage "**/coverage.opencover.xml" --tests "**/*.trx"
qualis analyze --run-tests "npm test" --tests reports/junit.xml   # run the tests first
qualis analyze --new-code origin/main            # new code since the merge base with origin/main
qualis analyze --no-fail --quiet                 # write the report, never fail the build
qualis analyze --as solution                     # a monorepo: one report per project
qualis analyze --projects "packages/*"           # only the packages, as a solution
```

## qualis rules

```bash
qualis rules [dir] [--json] [--config <file>]
```

कॉन्फ़िगर किए गए प्लगइन के नियम उनके प्रकार, लागू गंभीरता और चालू हैं या नहीं के साथ दिखाता है। `--json` संदर्भों सहित नियमों की पूरी परिभाषाएँ दिखाता है।

## qualis init

```bash
qualis init [dir] [--as project|solution] [--projects <globs>]
```

डिफ़ॉल्ट क्वालिटी गेट और रिपोर्ट की आम जगहों के साथ `qualis.config.json` लिखता है। मौजूदा फ़ाइल को अधिलेखित नहीं करता। जब फ़ोल्डर में कई प्रोजेक्ट हों, तो यह टर्मिनल में [प्रोजेक्ट/सॉल्यूशन का सवाल](several-projects.html#the-question) पूछता है और जवाब लिखता है; `--as` और `--projects` कमांड लाइन पर उसका जवाब देते हैं।

git रिपॉज़िटरी में यह फ़ोल्डर की `.gitignore` में `.qualis/` भी जोड़ता है, और फ़ाइल न हो तो बनाता है। अगर रिपॉज़िटरी की कोई `.gitignore` पहले से फ़ोल्डर को अनदेखा करती है, या फ़ाइल में उसके बारे में आपकी कोई पंक्ति है, जैसे `.qualis/history/` या `!.qualis/`, तो फ़ाइल नहीं बदली जाती। `qualis analyze` भी यही करता है जब वह [कई प्रोजेक्ट](several-projects.html) के बारे में जवाब सहेजने के लिए `qualis.config.json` बनाता है।

## qualis validate

```bash
qualis validate                       # the report of the current folder
qualis validate path/to/project       # the report of another folder
qualis validate .qualis/report.json   # a report file
```

रिपोर्ट को प्रकाशित स्कीमा से, और उसके डेटा को उसमें मौजूद [फ़िंगरप्रिंट](report-format.html#fingerprint) से जाँचता है। रिपोर्ट के ऊपर अपने टूल लिखते समय, और [अनुपालन के साक्ष्य](compliance-evidence.html) के दस्तावेज़ के साथ दिए गए डेटा को सत्यापित करने के लिए उपयोगी। रिपोर्ट अमान्य हो या विश्लेषण के बाद बदली गई हो, तो `2` के साथ समाप्त होता है।

`--fingerprint <sha256>` डेटा की तुलना किसी दूसरे स्रोत से मिले फ़िंगरप्रिंट से भी करता है, जैसे दस्तावेज़ पर छपा हुआ: रिपोर्ट बदलने वाला उसका फ़िंगरप्रिंट फिर से निकाल सकता है, इसलिए केवल यही तुलना साबित करती है कि डेटा दस्तावेज़ वाला ही है।

आर्ग्युमेंट वैकल्पिक है और रिपोर्ट फ़ाइल या फ़ोल्डर हो सकता है (डिफ़ॉल्ट: मौजूदा फ़ोल्डर)। फ़ोल्डर में, अगर `report.json` हो तो Qualis उसे लेता है, नहीं तो आउटपुट फ़ोल्डर की `report.json`: फ़ोल्डर के `qualis.config.json` (या `--config` से दी गई फ़ाइल) का `output.dir`, फिर `.qualis`। कोई रिपोर्ट न मिले, तो कमांड बताता है कि उसने कहाँ ढूँढा और `2` के साथ समाप्त होता है।

[सॉल्यूशन](several-projects.html) के रूट पर (ऐसा फ़ोल्डर जिसमें `.qualis/solution.json` हो और अपनी कोई रिपोर्ट न हो, या जिसे सॉल्यूशन के रूप में कॉन्फ़िगर किया गया हो) `validate` `solution.json` और हर प्रोजेक्ट की नवीनतम रिपोर्ट जाँचता है, और कोई न मिले या अमान्य हो तो `2` के साथ समाप्त होता है।

## qualis evidence

```bash
qualis evidence                       # from the report of the current folder
qualis evidence path/to/project       # from the report of another folder
```

नवीनतम विश्लेषण से ग्राहक या ऑडिटर के लिए HTML और PDF में दस्तावेज़ लिखता है, जिसमें उसके डेटा का फ़िंगरप्रिंट होता है। देखें [अनुपालन के साक्ष्य](compliance-evidence.html)। यह रिपोर्ट `qualis validate` की तरह ढूँढता है; [सॉल्यूशन](several-projects.html) के रूट पर हर प्रोजेक्ट के लिए एक दस्तावेज़ लिखता है।

| विकल्प | |
|---|---|
| `-c, --config <file>` | कॉन्फ़िगरेशन फ़ाइल जो बताती है कि रिपोर्ट कहाँ है। |
| `-o, --output <dir>` | लिखने का फ़ोल्डर (डिफ़ॉल्ट: रिपोर्ट के बगल में `evidence/<start of the fingerprint>/`)। सॉल्यूशन के लिए नहीं। |
| `-f, --format <list>` | `html`, `pdf` या दोनों (डिफ़ॉल्ट: `html,pdf`)। |
| `--template <file>` | आपका अपना HTML टेम्पलेट। |
| `--issues` | सभी समस्याओं की सूची जोड़ता है। |
| `--estimate` | [पुनर्निर्माण की अनुमानित लागत](compliance-evidence.html#estimated-rebuilding-cost) जोड़ता है। |
| `--day-rate <usd>` | अनुमान की दैनिक दर, डॉलर में (डिफ़ॉल्ट: `500`)। इसमें `--estimate` शामिल है। |

दस्तावेज़ लिखे जाने पर `0` के साथ समाप्त होता है, क्वालिटी गेट का परिणाम चाहे जो हो, और कोई न लिखा जा सके तो `2` के साथ: रिपोर्ट नहीं है, रिपोर्ट विश्लेषण के बाद बदली गई या बिना फ़िंगरप्रिंट वाले संस्करण ने लिखी, या PDF के लिए ब्राउज़र नहीं है।

## qualis result

```bash
qualis result                 # the latest analysis of the current folder
qualis result path/to/project
qualis result --json
```

नवीनतम विश्लेषण का परिणाम उसे दोबारा चलाए बिना दिखाता है: क्वालिटी गेट अपनी शर्तों के साथ और वही सारांश जो `qualis analyze` देता है। रिपोर्ट वैसे ही ढूँढता है जैसे `qualis validate`। [सॉल्यूशन](several-projects.html) के रूट पर हर प्रोजेक्ट की नवीनतम रिपोर्ट से सॉल्यूशन का सारांश दिखाता है (`--json` के साथ हर प्रोजेक्ट की एक प्रविष्टि); किसी प्रोजेक्ट का गेट फ़ेल हो तो `1` और किसी प्रोजेक्ट की रिपोर्ट न हो तो `2` के साथ समाप्त होता है।

| विकल्प | असर |
|---|---|
| `-c, --config <file>` | `output.dir` पता करने के लिए इस्तेमाल होने वाली कॉन्फ़िगरेशन फ़ाइल। |
| `--issues` | हर समस्या दिखाएँ। |
| `--json` | प्रोजेक्ट, विश्लेषण, क्वालिटी गेट, माप और एनवायरनमेंट वेरिएबल JSON में दिखाएँ। |
| `--no-fail` | क्वालिटी गेट फ़ेल होने पर भी `0` के साथ समाप्त हों। |

विश्लेषण का क्वालिटी गेट फ़ेल हो तो यह `1` के साथ समाप्त होता है, इसलिए CI का कोई चरण पिछले चरण की लिखी रिपोर्ट जाँच सकता है।

## qualis ui

```bash
qualis ui [dir...] [options]
```

इन फ़ोल्डरों (डिफ़ॉल्ट: मौजूदा फ़ोल्डर) के प्रोजेक्ट पर [Qualis UI](ui-install.html#with-npm) शुरू करता है; UI उन्हें केवल पढ़ता है। यह `{{npm-scope}}/qualis-ui` पैकेज का `qualis-ui start` चलाता है, जो अलग से इंस्टॉल होता है: `npm install --global {{npm-scope}}/qualis-ui`। विकल्प वही हैं जो `qualis-ui start` के हैं।

## qualis trust

```bash
qualis trust list
qualis trust revoke [dir]
```

`list` भरोसे के सवाल के आपके लिए याद रखे गए जवाब, तारीख और फ़ोल्डर के साथ दिखाता है; `revoke` किसी फ़ोल्डर (डिफ़ॉल्ट: मौजूदा) का जवाब भुला देता है, ताकि अगला विश्लेषण फिर पूछे। [सुरक्षा मॉडल](security.html#code-from-the-analysed-project-runs-only-when-you-trust-it) देखें।

## qualis plugin check

```bash
qualis plugin check <module>
qualis plugin check --command <program> [args...]
```

प्लगइन लेखकों के लिए: प्लगइन को लोड करता है, चाहे वह पथ या पैकेज के नाम से दिया गया मॉड्यूल हो या अपने आर्ग्युमेंट वाला प्रोग्राम, हर नियम के उदाहरण चलाता है और हर परिणाम को अनुबंध से जाँचता है ([अनुबंध की जाँच](language-plugins.html#3-the-contract-check) देखें)। प्लगइन अनुबंध का पालन करे तो `0`, न करे तो `1`, और गलत आर्ग्युमेंट पर `2` के साथ समाप्त होता है। प्लगइन चलाया जाता है: केवल अपना कोड जाँचें।

## एग्ज़िट कोड

`0` गेट पास हुआ (या `--no-fail`), `1` गेट फ़ेल हुआ, `2` कोई गड़बड़ी हुई। सॉल्यूशन के लिए: किसी भी प्रोजेक्ट का गेट फ़ेल हो तो `1`; किसी प्रोजेक्ट का विश्लेषण न हो सके, या फ़ोल्डर में कई प्रोजेक्ट हों और यह न बताया गया हो कि उसका विश्लेषण कैसे करना है, तो `2`।
