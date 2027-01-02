---
title: कॉन्फ़िगरेशन
description: qualis.config.json फ़ाइल: फ़ाइलें, प्लगइन, नियम, रिपोर्ट, नया कोड, क्वालिटी गेट और आउटपुट।
source: cb008c5ea880f786
---
Qualis प्रोजेक्ट के रूट से `qualis.config.json` (या `.qualis.json`) पढ़ता है। हर फ़ील्ड वैकल्पिक है; `qualis init` शुरुआती फ़ाइल लिखता है। फ़ाइल को [config.schema.json](schemas/config.schema.json) से जाँचा जाता है, और अमान्य फ़ाइल विश्लेषण को एग्ज़िट कोड 2 के साथ रोक देती है।

```json title="qualis.config.json"
{
  "$schema": "{{site-url}}schemas/config.schema.json",
  "project": { "key": "shop", "name": "Shop" },
  "exclude": ["**/generated/**"],
  "coverage": { "reports": ["coverage/lcov.info"] },
  "tests": { "run": "npm test", "reports": ["reports/junit.xml"] },
  "newCode": { "reference": "auto" },
  "rules": {
    "typescript:strict-equality": "off",
    "typescript:cognitive-complexity": { "params": { "max": 20 } }
  },
  "output": { "dir": ".qualis", "formats": ["json", "sarif"] }
}
```

## प्रोजेक्ट किससे बना है

Qualis टेस्ट छोड़कर पैकेज, फ़ाइलें और कोड देखता है, और प्रोजेक्ट को उसके अनुरूप टैग देता है। ये रिपोर्ट, टर्मिनल और [वेब UI](web-ui.html) में होते हैं; सॉल्यूशन में उसके सभी प्रोजेक्ट के टैग होते हैं।

| टैग | कब |
|---|---|
| `frontend` | पेज और स्टाइल: React या Blazor जैसा पेज का फ़्रेमवर्क, व्यू (`.cshtml`, `.erb`, `.tsx`…), स्टाइल शीट। |
| `backend` | सर्वर: Express, Fastify, NestJS, ASP.NET Core, Rails और ऐसे अन्य, Next.js के रूट, कोई `createServer()`। |
| `api` | ऐसा बैकएंड जिसे केवल उसके अपने पेज नहीं, दूसरों के प्रोग्राम भी कॉल कर सकते हैं। इनमें से एक काफ़ी है: वह कॉल करने वाले की API कुंजी पढ़ता है, दूसरे एप्लिकेशन को टोकन देता है, वेबहुक पाता है, या हर साइट के पेजों को जवाब देता है। OpenAPI विवरण केवल संस्करण वाले पतों (`/v1/…`) के साथ गिना जाता है, क्योंकि कई सर्वर अपने फ़ंक्शन का विवरण अपने ही पेजों के लिए देते हैं। |
| `database` | ड्राइवर या ORM, माइग्रेशन, स्कीमा या `.sql` फ़ाइलें। |

API के सुरक्षा नियम टैग पर निर्भर नहीं हैं: वे हर सर्वर पर चलते हैं। API को कौन कॉल करता है, यह हमेशा कोड में नहीं लिखा होता: जब कोई टैग न हो या गलत हो, तो सभी को खुद सेट करें। यह सूची Qualis को मिले टैग की जगह लेती है, और `[]` का मतलब कोई नहीं है:

```json
{ "project": { "tags": ["backend", "api", "database"] } }
```

## कई प्रोजेक्ट

कई प्रोजेक्ट वाले फ़ोल्डर में (वर्कस्पेस वाला मोनोरेपो, कई `.csproj` वाला .NET सॉल्यूशन) रूट की फ़ाइल बताती है कि उसका विश्लेषण कैसे करना है। [एक फ़ोल्डर में कई प्रोजेक्ट](several-projects.html) देखें।

| फ़ील्ड | अर्थ |
|---|---|
| `layout` | `"project"`: पूरे फ़ोल्डर के लिए एक रिपोर्ट। `"solution"`: पहचाने गए हर प्रोजेक्ट के लिए एक रिपोर्ट। |
| `solution.name` | सॉल्यूशन का नाम (डिफ़ॉल्ट: `.sln`, रूट की `package.json` का नाम, या फ़ोल्डर का नाम)। |
| `solution.projects` | रूट के सापेक्ष सदस्य फ़ोल्डर या glob (`packages/*`, `!packages/docs`); डिफ़ॉल्ट: पहचाने गए प्रोजेक्ट। `solution` अनुभाग होने का मतलब `"layout": "solution"` है। |
| `extends` | सदस्य की फ़ाइल में `false`: रूट की सेटिंग अनदेखी करें। नहीं तो सदस्य रूट का कॉन्फ़िगरेशन इस्तेमाल करता है, जिस पर उसका अपना कॉन्फ़िगरेशन लागू होता है। |

## फ़ाइलें

| फ़ील्ड | डिफ़ॉल्ट | अर्थ |
|---|---|---|
| `include` | `["**/*"]` | विश्लेषण की जाने वाली फ़ाइलों के glob पैटर्न, प्रोजेक्ट के रूट के सापेक्ष। |
| `exclude` | `[]` | छोड़ने के लिए अतिरिक्त पैटर्न। |
| `respectGitignore` | `true` | git वर्किंग ट्री के अंदर केवल वे फ़ाइलें ली जाती हैं जिन्हें git ट्रैक करता है या अनदेखा नहीं करता। |

ये पैटर्न हमेशा बाहर रहते हैं: `node_modules`, `.git`, `.qualis`, `dist`, `out`, `obj`, `*.min.js`, `*.Designer.cs`, `*.g.cs`, `*.g.i.cs`, `vendor/bundle`, `db/schema.rb`। 2 MB से बड़ी फ़ाइलें छोड़ी जाती हैं और रिपोर्ट के डायग्नोस्टिक में सूचीबद्ध होती हैं। फ़ाइल का विश्लेषण तभी होता है जब कोई प्लगइन उसका एक्सटेंशन सँभालता हो।

`bin`, `build` और `coverage` नाम के फ़ोल्डरों में सोर्स कोड भी हो सकता है और टूल का लिखा आउटपुट भी, इसलिए Qualis हर एक को अलग से देखता है। फ़ोल्डर का विश्लेषण तब होता है जब git उसकी फ़ाइलों को ट्रैक करता हो, या जब वह न प्रोजेक्ट के रूट में हो और न किसी मैनिफ़ेस्ट (`package.json`, `*.csproj`, `Gemfile`…) के बगल में, जैसे `src/coverage`। git के बाहर केवल दूसरी स्थिति लागू होती है। इन फ़ोल्डरों में सोर्स मैप, असेंबली (`*.dll`) और कवरेज रिपोर्ट (`lcov.info`…) आउटपुट की पहचान हैं: जो कुछ उनके बगल में या उनके नीचे है, वह छोड़ दिया जाता है, भले ही वह रिपॉज़िटरी में हो। git में रखे किसी और आउटपुट को छोड़ने के लिए, जैसे बिना सोर्स मैप का बंडल, उसे `exclude` में जोड़ें।

### टेस्ट कोड

`tests.sources` में टेस्ट कोड के glob पैटर्न होते हैं। टेस्ट फ़ाइलों का विश्लेषण होता है और वे रिपोर्ट में होती हैं (`"test": true`), लेकिन वे आकार, जटिलता, दोहराव और कवरेज के मापों से बाहर रहती हैं, और उनकी पंक्तियाँ ऋण अनुपात में नहीं गिनी जातीं। उनका आकार अलग से `measures.overall.testCode` में बताया जाता है।

| फ़ील्ड | डिफ़ॉल्ट | अर्थ |
|---|---|---|
| `tests.sources` | `**/*.test.*`, `**/*.spec.*`, `**/*.cy.*`, `**/__tests__/**`, `**/__mocks__/**`, `**/test/**`, `**/tests/**`, `**/e2e/**`, `**/cypress/**`, `**/*.Tests/**`, `**/*.UnitTests/**`, `**/*.IntegrationTests/**`, `**/*Tests.cs`, `**/spec/**/*.rb`, `**/*_spec.rb`, `**/*_test.rb` | टेस्ट कोड के पैटर्न। डिफ़ॉल्ट सूची की जगह लेते हैं; `[]` हर फ़ाइल को प्रोडक्शन कोड मानता है। |

डिफ़ॉल्ट मान `testing/` जैसे फ़ोल्डर शामिल नहीं करते, जिनमें टेस्ट के सहायक हो सकते हैं, पर प्रोडक्शन कोड भी (दस्तावेज़ों का पेज, उपयोगकर्ताओं को दी जाने वाली `*.Testing` लाइब्रेरी)। जब वे टेस्ट कोड हों, तो उन्हें जोड़ें:

```json
{ "tests": { "sources": ["**/*.test.*", "**/tests/**", "packages/indexer/src/testing/**"] } }
```


हर नियम का एक **दायरा** होता है: `main` (प्रोडक्शन कोड), `test` (टेस्ट कोड) या `all`। जो नियम दायरा नहीं बताते, वे बग बताने पर सारे कोड पर लागू होते हैं, नहीं तो केवल प्रोडक्शन कोड पर: नामकरण के चलन, जटिलता की सीमाएँ और सुरक्षा हॉटस्पॉट टेस्ट में कम ही मायने रखते हैं, जबकि टेस्ट का बग टेस्ट को ही गलत बना देता है। टेस्ट कोड में मिली समस्याएँ कुल संख्या और रेटिंग में बाकी की तरह गिनी जाती हैं। नियमों की सूची हर नियम का दायरा दिखाती है; नियम के कॉन्फ़िगरेशन में `scope` उसे बदलता है।

## प्लगइन

`plugins` में लोड किए जाने वाले प्लगइन होते हैं और यह डिफ़ॉल्ट सूची की जगह लेता है। साथ आए प्लगइन, उनके विकल्प और दूसरे प्लगइन जोड़ने के लिए [प्लगइन जोड़ें](add-plugins.html) देखें।

## नियम

`rules` की हर कुंजी एक नियम की id है। मान इनमें से एक होता है:

| मान | असर |
|---|---|
| `"off"` | नियम बंद करें। |
| `"on"` | नियम को उसकी डिफ़ॉल्ट गंभीरता के साथ चालू करें। |
| `"blocker"` … `"info"` | नियम को इस गंभीरता के साथ चालू करें। |
| `{ "enabled", "severity", "params", "exclude", "scope" }` | पूरा रूप: `params` नियम के पैरामीटर तय करता है, `exclude` उन फ़ाइलों के glob पैटर्न देता है जिन पर नियम लागू नहीं होता, और `scope` (`main`, `test` या `all`) वह कोड जिस पर वह लागू होता है ([टेस्ट कोड](#test-code) देखें)। |

```json
{
  "rules": {
    "csharp:no-hardcoded-credentials": { "exclude": ["samples/**"] },
    "typescript:no-unsafe-html-sink": { "scope": "all" },
    "typescript:too-many-parameters": { "severity": "minor", "params": { "max": 5 } }
  }
}
```

अज्ञात नियम id और पैरामीटर रिपोर्ट के डायग्नोस्टिक में चेतावनी के रूप में बताए जाते हैं। आयातित रिपोर्ट के नियम (`external:<tool>:<rule>`, [बाहरी समस्याएँ](external-issues.html) देखें) `params` को छोड़कर वही सेटिंग लेते हैं। [नियमों की सूची](rules/index.html) में हर नियम अपने पैरामीटर के साथ है।

कुछ नियम डिफ़ॉल्ट रूप से बंद हैं, क्योंकि वे उपयोगी हैं या नहीं, यह प्रोजेक्ट पर निर्भर है: कई बार लिखे गए टेक्स्ट (`typescript:repeated-text`, `csharp:repeated-text`, `ruby:repeated-text`), बिना नाम की संख्याएँ (`eslint:no-magic-numbers`, `eslint:ts-no-magic-numbers`, `csharp:magic-number`, `ruby:magic-number`), कंसोल का आउटपुट (`eslint:no-console`, `csharp:console-output`), सर्वर से न भेजे गए सुरक्षा हेडर (`typescript:missing-security-headers`, `csharp:missing-security-headers`) और वहाँ jQuery जहाँ भाषा काफ़ी है (`typescript:jquery-native-equivalent`)। इन्हें `"on"` से या पैरामीटर से चालू करें:

```json
{
  "rules": {
    "csharp:magic-number": "on",
    "typescript:repeated-text": { "enabled": true, "params": { "max": 5 } }
  }
}
```

नियम पैक के कुछ नियम Qualis के समकक्ष नियम की **जगह लेते हैं**: जैसे `roslyn:ca5351` नियम `csharp:no-weak-hash` की, और `eslint:no-eval` नियम `typescript:no-eval` की। जब तक जगह लेने वाला नियम चालू है और उसका पैक चल सका, तब तक बदला गया नियम नहीं चलता (.NET के बिना Roslyn पैक C# के नियमों को वैसे ही रहने देता है)। बदले गए नियम को `rules` में लिखने पर दोनों रहते हैं। रिपोर्ट के डायग्नोस्टिक हर बदलाव की सूची देते हैं।

### प्रोजेक्ट का लिंटर तय करता है

जिस टीम ने लिंटर कॉन्फ़िगर किया, उसने अपने नियम चुन लिए। जब विश्लेषित प्रोजेक्ट में ESLint, Oxlint या .NET एनालाइज़र का कॉन्फ़िगरेशन हो, तो Qualis का हर वह नियम जो उनके किसी नियम वाली ही समस्या पहचानता है, लिंटर की सेटिंग मानता है, जब तक `rules` उसे तय न करे:

| लिंटर समकक्ष नियम को सेट करता है | Qualis का नियम |
|---|---|
| `off` (ESLint `0`, Oxlint `allow`, .NET `none` या `silent`) | नहीं चलता। |
| `error` (ESLint `2`, Oxlint `deny`, .NET `error`) | `major` या अपनी इससे ऊँची गंभीरता के साथ चलता है। |
| `warn` (ESLint `1`, .NET `warning`) | `minor` या अपनी इससे कम गंभीरता के साथ चलता है। |
| .NET `suggestion` | `info` के साथ चलता है। |
| कुछ नहीं | अपने डिफ़ॉल्ट मान रखता है। |

डिफ़ॉल्ट रूप से बंद Qualis नियम तब चलता है जब लिंटर उसका समकक्ष चालू करे। जब किसी नियम के कई समकक्ष हों (`no-unused-vars` और `@typescript-eslint/no-unused-vars`), तो सबसे ऊँची सेटिंग मानी जाती है। [नियमों की सूची](rules/index.html) में हर नियम का पेज उसके समकक्ष बताता है, और `rules` का मान हमेशा लिंटर से ऊपर रहता है।

Qualis प्रोजेक्ट के फ़ोल्डर में ये फ़ाइलें ढूँढता है:

| लिंटर | बिना कोड चलाए पढ़ी जाती हैं | केवल तब पढ़ी जाती हैं जब प्रोजेक्ट [भरोसेमंद](security.html) हो |
|---|---|---|
| ESLint | `.eslintrc.json`, `.eslintrc`, `package.json` में `eslintConfig` (इनमें तय `rules`) | `eslint.config.js` (`.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`), `.eslintrc.js`, `.eslintrc.cjs`: प्रोजेक्ट में इंस्टॉल ESLint प्रीसेट सहित इनके नियम निकालता है |
| Oxlint | `.oxlintrc.json` | `oxlint.config.ts` (और `.js`, `.mjs`…): प्रोजेक्ट का `oxlint --print-config` |
| .NET एनालाइज़र | `.editorconfig` में `dotnet_diagnostic.<id>.severity`, फिर `.globalconfig` | |

जब प्रोजेक्ट भरोसेमंद न हो, या कोई कॉन्फ़िगरेशन पढ़ा न जा सके, तो Qualis को उसकी सेटिंग नहीं पता होतीं: उससे ओवरलैप करने वाले Qualis नियम नहीं चलते, और रिपोर्ट के डायग्नोस्टिक की एक चेतावनी उनकी संख्या बताती है। `--trust` के साथ चलाएँ, या लिंटर की अपनी रिपोर्ट [`--external`](external-issues.html) से आयात करें।

### किसी समस्या को दबाना

जब कोई समस्या जानबूझकर रखा गया अपवाद हो, तो टिप्पणी में एक निर्देश लिखें, और `--` के बाद कारण:

```ts
// qualis-ignore-next-line typescript:no-weak-hash -- ETag only, not a security use
const etag = createHash("md5").update(body).digest("hex");

const data = eval(trusted); // qualis-ignore-line typescript:no-eval -- input built above
```

| निर्देश | दायरा |
|---|---|
| `qualis-ignore-line [rule-id …]` | टिप्पणी वाली पंक्ति। |
| `qualis-ignore-next-line [rule-id …]` | टिप्पणी के बाद की पंक्ति। |
| `qualis-ignore-file [rule-id …]` | पूरी फ़ाइल। |

नियम की id के बिना निर्देश हर नियम पर लागू होता है। नियम की id लिखना बेहतर है, ताकि उसी पंक्ति की नई समस्याएँ फिर भी बताई जाएँ।

## रिपोर्ट

| फ़ील्ड | अर्थ |
|---|---|
| `coverage.reports` | LCOV, Cobertura XML, OpenCover XML, JaCoCo XML, Clover XML या Go कवरेज प्रोफ़ाइल फ़ाइलों के glob पैटर्न। [कवरेज और टेस्ट](coverage-and-tests.html) देखें। |
| `coverage.missingFiles` | `"uncovered"` (डिफ़ॉल्ट) रिपोर्ट में मौजूद भाषाओं की उन सोर्स फ़ाइलों को बिना कवरेज गिनता है जिनका नाम किसी रिपोर्ट में नहीं है; `"ignore"` उन्हें छोड़ देता है। |
| `coverage.exclude` | टेस्ट कोड के अलावा वे फ़ाइलें जिनसे कवरेज की उम्मीद नहीं है (डिफ़ॉल्ट: `*.d.ts` और `*.config.*` फ़ाइलें)। डिफ़ॉल्ट सूची की जगह लेता है। |
| `tests.run` | कमांड लाइन या उनकी सूची, जो विश्लेषण से पहले प्रोजेक्ट के रूट से सिस्टम शेल में चलती है, जैसे `"dotnet test --logger trx"` या `["npm test", "pytest --junitxml=reports/pytest.xml"]`। कमांड विफल होने पर चेतावनी मिलती है; विश्लेषण जारी रहता है। केवल तब चलती है जब प्रोजेक्ट भरोसेमंद हो (`--trust`, [सुरक्षा मॉडल](security.html) देखें)। [विश्लेषण से पहले टेस्ट चलाना](coverage-and-tests.html#run-the-tests-before-the-analysis) देखें। |
| `tests.timeoutMinutes` | हर `tests.run` कमांड की समय सीमा, मिनटों में (डिफ़ॉल्ट 60)। तब तक चल रहा कमांड अपनी शुरू की सभी प्रोसेस के साथ रोक दिया जाता है और चेतावनी के रूप में बताया जाता है; विश्लेषण जारी रहता है। |
| `tests.reports` | JUnit XML या Visual Studio TRX फ़ाइलों के glob पैटर्न। |
| `externalIssues.reports` | दूसरे लिंटर और एनालाइज़र की SARIF 2.1.0 या ESLint JSON रिपोर्ट के glob पैटर्न। [बाहरी समस्याएँ](external-issues.html) देखें। |
| `externalIssues.types` | बाहरी नियम की id के अनुसार समस्या का प्रकार (`external:<tool>:<rule>`, `*` किसी भी पाठ से मेल खाता है)। डिफ़ॉल्ट: कोड स्मेल, या जिन नियमों पर टूल सुरक्षा का टैग लगाए उनके लिए सुरक्षा हॉटस्पॉट। |
| `externalIssues.dotnetErrorLogs` | हर `.csproj` और `.vbproj` का बिल्ड गड़बड़ी लॉग (SARIF) उसी प्रोजेक्ट की फ़ाइलों के लिए पढ़ें (डिफ़ॉल्ट `true`)। [.NET बिल्ड के गड़बड़ी लॉग](external-issues.html#net-build-error-logs) देखें। |
| `externalIssues.effortMinutes` | एक बाहरी समस्या ठीक करने की मेहनत, मिनटों में (डिफ़ॉल्ट 5)। |
| `dependencies.enabled` | तय किए गए पैकेज संस्करणों को ज्ञात सुरक्षा कमज़ोरियों के लिए जाँचें (डिफ़ॉल्ट `true`)। [असुरक्षित निर्भरताएँ](dependencies.html) देखें। |
| `dependencies.sources` | एडवाइज़री डेटाबेस: `osv`, `github`, `nvd` में से कोई भी (डिफ़ॉल्ट तीनों)। |
| `dependencies.offline` | केवल एडवाइज़री कैश इस्तेमाल करें (डिफ़ॉल्ट `false`)। |
| `dependencies.cacheDir`, `dependencies.cacheHours` | कैश फ़ोल्डर (डिफ़ॉल्ट यूज़र का कैश फ़ोल्डर; `null` उसे बंद करता है) और जवाब की अवधि (डिफ़ॉल्ट 24 घंटे)। जो प्रोजेक्ट भरोसेमंद नहीं है, उसके लिए प्रोजेक्ट के बाहर के फ़ोल्डर की जगह डिफ़ॉल्ट फ़ोल्डर लिया जाता है। |
| `dependencies.privatePackages` | `skip` (डिफ़ॉल्ट): निजी रजिस्ट्री के पैकेज एडवाइज़री डेटाबेस को नहीं भेजे जाते और एक नोट में सूचीबद्ध होते हैं; `check`: उन्हें भी भेजें। |
| `dependencies.timeoutSeconds` | हर स्रोत की समय सीमा (डिफ़ॉल्ट 120)। |
| `dependencies.exclude` | पैकेज के नाम (glob) जो स्रोतों को कभी नहीं भेजे जाते। |
| `dependencies.ignore` | स्वीकार की गई सुरक्षा कमज़ोरियाँ: `{ "id", "reason", "package"?, "until"? }`। |

कमांड लाइन विकल्प `--coverage`, `--tests`, `--run-tests` और `--external` इन सूचियों की जगह लेते हैं; `--no-run-tests` `tests.run` छोड़ देता है।

## नया कोड

`newCode.reference` वह git संदर्भ तय करता है जिससे नए कोड की तुलना होती है: `"auto"` (डिफ़ॉल्ट), कोई ब्रांच, टैग या कमिट जैसे `"origin/main"`, या नए कोड की पहचान बंद करने के लिए `null`। [नया कोड](new-code.html) देखें।

## दोहराव

| फ़ील्ड | डिफ़ॉल्ट | अर्थ |
|---|---|---|
| `duplication.enabled` | `true` | दोहराव की पहचान चालू या बंद करें। |
| `duplication.minTokens` | `100` | दोहराए गए ब्लॉक की न्यूनतम लंबाई, टोकन में। |
| `duplication.minLines` | `10` | ब्लॉक कम से कम कितनी पंक्तियों में फैला हो। |
| `duplication.exclude` | `[]` | वे फ़ाइलें जिनका विश्लेषण होता है, पर दोहराव नहीं जाँचा जाता। |

## क्वालिटी गेट और रेटिंग

`qualityGate` गेट तय करता है ([क्वालिटी गेट](quality-gate.html) देखें)। `ratings.developmentCostMinutesPerLine` (डिफ़ॉल्ट 30) और `ratings.maintainabilityThresholds` (डिफ़ॉल्ट `[5, 10, 20, 50]`) रखरखाव रेटिंग को समायोजित करते हैं ([रेटिंग और तकनीकी ऋण](ratings.html) देखें)।

## सीमाएँ

Qualis डिफ़ॉल्ट रूप से जो भी सीमाएँ लागू करता है, और उन्हें कहाँ बदलें। डिफ़ॉल्ट मान वही हैं जो अधिकतर कोड विश्लेषण टूल इस्तेमाल करते हैं।

| सीमा | डिफ़ॉल्ट | इससे बदलें |
|---|---|---|
| फ़ंक्शन की संज्ञानात्मक जटिलता | 15 | `rules["typescript:cognitive-complexity"].params.max`, `rules["csharp:cognitive-complexity"].params.max`, `rules["ruby:cognitive-complexity"].params.max` |
| फ़ंक्शन की साइक्लोमैटिक जटिलता (नियम डिफ़ॉल्ट रूप से बंद) | 10 | `rules["typescript:function-complexity"].params.max`, `rules["csharp:function-complexity"].params.max`, `rules["ruby:function-complexity"].params.max` |
| फ़ंक्शन के पैरामीटर | 7 | `rules["typescript:too-many-parameters"].params.max`, `rules["csharp:too-many-parameters"].params.max`, `rules["ruby:too-many-parameters"].params.max` |
| फ़ाइल के कोड की पंक्तियाँ | 1000 | `rules["typescript:file-too-long"].params.max`, `rules["csharp:file-too-long"].params.max`, `rules["ruby:file-too-long"].params.max` |
| दोहराया गया ब्लॉक | 100 टोकन, 10 पंक्तियाँ | `duplication.minTokens`, `duplication.minLines` |
| रखरखाव रेटिंग: A, B, C, D के लिए ऋण अनुपात की सीमाएँ | 5, 10, 20, 50 % | `ratings.maintainabilityThresholds` |
| ऋण अनुपात के लिए एक पंक्ति की विकास लागत | 30 मिनट | `ratings.developmentCostMinutesPerLine` |
| नए कोड पर क्वालिटी गेट | 0 नई समस्याएँ, 0 नए सुरक्षा हॉटस्पॉट, कवरेज ≥ 80 %, दोहराई गई पंक्तियाँ ≤ 3 % | `qualityGate` |
| पूरे प्रोजेक्ट पर क्वालिटी गेट | सुरक्षा रेटिंग C या बेहतर, 0 फ़ेल टेस्ट, 0 विश्लेषण न हुई फ़ाइलें | `qualityGate` |

रिपॉज़िटरी का एक टेस्ट इस तालिका को कोड के डिफ़ॉल्ट मानों से मिलाता है।

## आउटपुट

| फ़ील्ड | डिफ़ॉल्ट | अर्थ |
|---|---|---|
| `output.dir` | `.qualis` | रिपोर्ट का फ़ोल्डर, प्रोजेक्ट के रूट के सापेक्ष। |
| `output.formats` | `["json"]` | `json` `report.json` लिखता है, `sarif` `report.sarif` लिखता है। |
| `output.includeSources` | `false` | फ़ाइलों की सामग्री `report.json` में डालें, उन व्यूअर के लिए जिनकी सोर्स तक पहुँच नहीं है। |
| `output.history` | `20` | `<dir>/history` में रखे जाने वाले विश्लेषण, नवीनतम सहित; `0` इतिहास बंद करता है। |
