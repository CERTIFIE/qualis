---
title: ट्यूटोरियल: TypeScript प्लगइन
description: खाली फ़ोल्डर से शुरू करके TypeScript में Qualis का भाषा प्लगइन लिखें, टेस्ट करें, जाँचें और प्रकाशित करें, चलते हुए प्लगइन के पूरे कोड के साथ।
source: cee43cbb412e8051
---
यह ट्यूटोरियल Java की `.properties` फ़ाइलों के लिए एक भाषा प्लगइन लिखता है, जिसमें दो नियम हैं: दो बार परिभाषित कुंजी, और स्पेस पर ख़त्म होने वाला मान। अंत में आपके पास चलता हुआ प्लगइन, उसके टेस्ट और प्रकाशित करने लायक पैकेज होगा। इस पेज पर दिखाई गई हर फ़ाइल वही कोड है जिसे Qualis के टेस्ट चलाते हैं, इसलिए वह जैसी लिखी है वैसी ही काम करती है।

आपको Node.js 22.18 या नया चाहिए, जो इस ट्यूटोरियल की तरह TypeScript सोर्स को सीधे चलाता है, और npm चाहिए। चरण 6 का प्रकाशित पैकेज JavaScript है और Qualis की तरह Node.js 20.19 पर चलता है। [भाषा प्लगइन गाइड](language-plugins.html) पूरा अनुबंध है; यह पेज वे हिस्से दिखाता है जो पहले प्लगइन के लिए ज़रूरी हैं।

## 1. पैकेज बनाएँ

```bash
mkdir qualis-plugin-properties && cd qualis-plugin-properties
npm init -y
npm install @qualis/plugin-api@npm:{{npm-scope}}/qualis-plugin-api
npm install --save-dev vitest
```

API उसी नाम से इंस्टॉल होता है जो सोर्स में है, `@qualis/plugin-api`, ताकि नीचे के इंपोर्ट बिना बदले काम करें। यह सामान्य निर्भरता है, डेवलपमेंट निर्भरता नहीं: प्लगइन चलते समय इसका इस्तेमाल करता है। यह अनुबंध के टाइप और कुछ सहायक देता है: `definePlugin`, `LineIndex` (पंक्ति और कॉलम की स्थितियाँ), `Suppressions` (`qualis-ignore-*` कमेंट)।

{{include:examples/properties-plugin/package.json}}

`npm init` की बनाई `package.json` को बदलकर ऐसी कर दें: `"type": "module"`, और `main` की जगह `exports`। `exports` TypeScript सोर्स की ओर इशारा करता है, जिसे Node.js जैसा है वैसा ही चलाता है। प्रकाशित करने के लिए [चरण 6](#6-publish-it) देखें।

## 2. प्लगइन और उसके नियम बताएँ

प्लगइन यानी उसका **मैनिफ़ेस्ट** (id, नाम, संस्करण, वे भाषाएँ जो वह सँभालता है, और उसके नियम) और वे फ़ंक्शन जिन्हें होस्ट कॉल करता है। मैनिफ़ेस्ट वह ऑब्जेक्ट है जो नीचे की फ़ाइल के अंत में `definePlugin` को दिया जाता है।

हर नियम बताता है कि वह क्या रिपोर्ट करता है और क्यों। तीन फ़ील्ड सबसे अहम हैं:

- `references`: समस्या का कम से कम एक आधिकारिक स्रोत। यहाँ, `java.util.Properties.load` का दस्तावेज़, जो बताता है कि फ़ाइल कैसे पढ़ी जाती है। जिस नियम में कोई स्रोत न हो, स्कीमा उसे अस्वीकार कर देता है ([नियमों को स्रोत चाहिए](plugins.html#rules-need-sources))।
- `rationale`: समस्या अपने शब्दों में, स्रोत से कॉपी की हुई नहीं।
- `noncompliantExample` और `compliantExample`: एक कोड अंश जिस पर नियम समस्या बताता है और एक जिस पर नहीं बताता। चरण 4 के टेस्ट और `qualis plugin check` इन्हें चलाते हैं।

नियम के id प्लगइन के id से शुरू होते हैं (`properties:duplicate-key`); प्रकार (`bug`, `vulnerability`, `security-hotspot`, `code-smell`) तय करता है कि समस्या कौन-सी रेटिंग घटाती है ([रेटिंग](ratings.html))।

## 3. फ़ाइल का विश्लेषण करें

होस्ट हर फ़ाइल के लिए एक बार `analyzeFile` को कॉल करता है और फ़ाइल, उसकी सामग्री और चालू नियम देता है। यह **फ़ाइल विश्लेषण** लौटाता है:

- `issues`: हर समस्या के लिए एक, नियम id, संदेश और रेंज के साथ। स्थितियाँ 1 से शुरू होने वाली पंक्तियाँ और कॉलम हैं, और कॉलम UTF-16 कोड यूनिट में गिने जाते हैं; अंतिम कॉलम शामिल नहीं होता ([स्थितियाँ](language-plugins.html#positions))। केवल वे नियम रिपोर्ट करें जो अनुरोध की सूची में हैं।
- `measures`: पंक्तियाँ, कोड की पंक्तियाँ, कमेंट की पंक्तियाँ, फ़ंक्शन, क्लास, स्टेटमेंट और दोनों जटिलताएँ, जैसा [मेट्रिक](metrics.html) में परिभाषित है। कमेंट की पंक्ति तभी गिनी जाती है जब उसमें कोई अक्षर या अंक हो, इसलिए `# ----` नहीं गिनी जाती। `.properties` फ़ाइल में फ़ंक्शन नहीं होते, इसलिए ज़्यादातर मान 0 हैं ([बिना कोड वाली भाषाएँ](language-plugins.html#languages-without-code))।
- `codeLines`: कोड वाली पंक्तियाँ, ताकि Qualis [नए कोड](new-code.html) को पंक्ति दर पंक्ति माप सके।
- `executableLines`: `[]`, क्योंकि फ़ाइल में कुछ भी नहीं चलता; इस फ़ील्ड के बिना, कवरेज रिपोर्ट वाला प्रोजेक्ट उसकी पंक्तियों को बिना कवरेज वाली गिनेगा।

दबाने वाले कमेंट मुफ़्त में मिल जाते हैं: `Suppressions.parse` आपके दिए कमेंट से `qualis-ignore-line`, `qualis-ignore-next-line` और `qualis-ignore-file` निर्देश पढ़ता है (हर कमेंट अपनी पंक्तियों और `#` सहित अपने टेक्स्ट के साथ), और `isSuppressed` बताता है कि समस्या दबाई गई है या नहीं।

प्लगइन एक ही फ़ाइल है। इसे बाँटने के लिए बाकी फ़ाइलें उनके `.ts` एक्सटेंशन के साथ इंपोर्ट करें (`import { RULES } from "./rules.ts"`): Node.js उन्हें वैसे ही चलाता है, और चरण 6 का `tsconfig.json` इंपोर्ट को `.js` में बदल देता है।

{{include:examples/properties-plugin/src/index.ts}}

## 4. टेस्ट करें

हर नियम को उसके अपने उदाहरणों पर और उन मामलों पर जाँचें जिनमें ग़लती आसानी से होती है: स्थितियाँ, जारी रहने वाली पंक्तियाँ, दबाने वाले कमेंट। `analyzeProperties` एक सामान्य फ़ंक्शन है, इसलिए टेस्ट उसे सीधे कॉल करते हैं।

{{include:examples/properties-plugin/test/plugin.test.ts}}

```bash
npx vitest run
```

## 5. किसी प्रोजेक्ट पर आज़माएँ

जिस प्रोजेक्ट का विश्लेषण करना है, उसकी `qualis.config.json` में प्लगइन को पाथ से बताएँ। पाथ `./` या `../` से शुरू होता है (प्रोजेक्ट के रूट से) या पूर्ण होता है; इनके बिना लिखा नाम पैकेज का नाम है:

```json title="qualis.config.json"
{
  "plugins": [{ "module": "../qualis-plugin-properties/src/index.ts" }]
}
```

```bash
qualis rules            # the two rules of the plugin are listed
qualis analyze --trust  # a plugin named by path is code of the project: Qualis asks before it runs it
```

फिर Qualis से प्लगइन को अनुबंध के हिसाब से जँचवाएँ: वह हर नियम के उदाहरण चलाता है और हर नतीजा जाँचता है। `plugin check` पाथ या पैकेज का नाम लेता है और प्लगइन को बिना पूछे चलाता है, क्योंकि आप अपना ही कोड बता रहे हैं।

```bash
qualis plugin check ../qualis-plugin-properties/src/index.ts
```

## 6. प्रकाशित करें

npm पैकेज में JavaScript जाता है: सोर्स को `tsc` से कंपाइल करें और `exports` को नतीजे की ओर इशारा करने दें।

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "outDir": "dist",
    "declaration": true,
    "strict": true,
    "rewriteRelativeImportExtensions": true
  },
  "include": ["src"]
}
```

`package.json` में `"exports": "./dist/index.js"` सेट करें, `"files": ["dist"]` और एक `"build": "tsc"` स्क्रिप्ट जोड़ें, फिर `npm publish` चलाएँ। उपयोगकर्ता पैकेज इंस्टॉल करके उसका नाम `plugins` में लिखते हैं ([प्लगइन जोड़ें](add-plugins.html)); CLI के साथ इंस्टॉल प्लगइन के लिए भरोसा ज़रूरी नहीं।

आगे: किसी दूसरी भाषा में लिखे प्लगइन के लिए यही चरण, [ट्यूटोरियल: किसी भी भाषा में प्लगइन](process-plugin-tutorial.html) में।
