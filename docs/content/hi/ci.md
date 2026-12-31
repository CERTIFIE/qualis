---
title: CI में एकीकरण
description: पाइपलाइन में विश्लेषण चलाएँ, क्वालिटी गेट फ़ेल होने पर बिल्ड रोकें और SARIF प्रकाशित करें।
source: 977dcd6f7d995b7a
---
CLI ऐसे कोड के साथ समाप्त होता है, जिस पर पाइपलाइन कार्रवाई कर सकती है:

| एग्ज़िट कोड | अर्थ |
|---|---|
| `0` | क्वालिटी गेट पास हुआ, या `--no-fail` दिया गया था। |
| `1` | क्वालिटी गेट फ़ेल हुआ। |
| `2` | विश्लेषण नहीं चल सका (अमान्य कॉन्फ़िगरेशन, प्लगइन की विफलता, संदर्भ नहीं मिला), या फ़ोल्डर में कई प्रोजेक्ट हैं और न कॉन्फ़िगरेशन, न `--as` बताता है कि उसका विश्लेषण कैसे करना है। |

कई प्रोजेक्ट वाले मोनोरेपो या .NET सॉल्यूशन के लिए चुनाव `qualis.config.json` में कमिट होना चाहिए (`"layout": "project"`, या `solution` अनुभाग, जैसा `qualis init` लिखता है), या पाइपलाइन में `--as project|solution` होना चाहिए: CI उस सवाल का जवाब नहीं दे सकता जो टर्मिनल पूछता है। [एक फ़ोल्डर में कई प्रोजेक्ट](several-projects.html) देखें।

पुल रिक्वेस्ट पर नया कोड अपने आप पहचाना जाता है: Qualis लक्ष्य ब्रांच `GITHUB_BASE_REF` (GitHub Actions), `SYSTEM_PULLREQUEST_TARGETBRANCH` (Azure DevOps) या `CI_MERGE_REQUEST_TARGET_BRANCH_NAME` (GitLab) से पढ़ता है। पाइपलाइन को इतना इतिहास लाना होगा कि `git merge-base` साझा पूर्वज ढूँढ सके: शैलो क्लोन होने पर Qualis चेतावनी देता है कि नया कोड तय नहीं किया जा सकता ([CI में चेकआउट](new-code.html#ci-checkouts) देखें)।

CI में विश्लेषण `--strict` के साथ चलाएँ: तब क्वालिटी गेट की जिन शर्तों के लिए डेटा नहीं है (चेकआउट के कारण नया कोड नहीं, कवरेज या टेस्ट रिपोर्ट अनुपस्थित है या उसमें किसी विश्लेषित फ़ाइल का नाम नहीं), वे बिना जाँचे पास होने के बजाय गेट को फ़ेल करती हैं। [डेटा नहीं](quality-gate.html#no-data) देखें।

## GitHub Actions

```yaml title=".github/workflows/quality.yml"
name: quality
on: [pull_request]
permissions:
  contents: read
  security-events: write
jobs:
  qualis:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - run: npm test -- --coverage
      - run: npx qualis analyze . --strict --format json,sarif --coverage coverage/lcov.info
      - uses: github/codeql-action/upload-sarif@v3
        if: always()
        with:
          sarif_file: .qualis/report.sarif
```

यह वर्कफ़्लो प्रोजेक्ट की डेवलपमेंट निर्भरताओं वाला `qualis` चलाता है ([CLI इंस्टॉल करें](installation.html#or-add-it-to-a-project) देखें): यह npmjs से आता है, इसलिए `npm ci` को रजिस्ट्री कॉन्फ़िगरेशन या टोकन नहीं चाहिए।

## Azure DevOps

```yaml title="azure-pipelines.yml"
steps:
  - checkout: self
    fetchDepth: 0
  - task: UseDotNet@2
    inputs:
      version: 8.x
  - script: dotnet test --logger trx --collect "XPlat Code Coverage"
    displayName: Tests
  - script: npx qualis analyze . --strict --tests "**/*.trx" --coverage "**/coverage.cobertura.xml"
    displayName: Qualis
```

दूसरा तरीका: `qualis.config.json` के [`tests.run`](coverage-and-tests.html#run-the-tests-before-the-analysis) में टेस्ट कमांड लिखें और `qualis analyze --trust` चलाएँ (या `QUALIS_TRUST=1` सेट करें): तब Qualis उन्हें खुद चलाता है, और वही कॉन्फ़िगरेशन डेवलपर के कंप्यूटर और पाइपलाइन दोनों पर काम करता है। `--trust` के बिना पाइपलाइन इन्हें नहीं चलाती, क्योंकि कॉन्फ़िगरेशन रिपॉज़िटरी से आता है। फ़ोर्क से आई पुल रिक्वेस्ट पर कभी भरोसा न करें: [CI में पुल रिक्वेस्ट का विश्लेषण](security.html#analysing-pull-requests-in-ci) देखें।

## रिपोर्ट सँभालकर रखें

`.qualis/report.json` को बिल्ड आर्टिफ़ैक्ट के रूप में रखें: इसमें व्यूअर के लिए ज़रूरी सब कुछ है, और दो रिपोर्ट की तुलना दिखाती है कि गुणवत्ता कैसे बदल रही है। जब व्यूअर को रिपॉज़िटरी तक पहुँच न हो, तो `--include-sources` जोड़ें; ऐसी रिपोर्ट में सोर्स कोड होता है, इसलिए उसे वहीं प्रकाशित करें जहाँ कोड पढ़ा जा सकता हो।
