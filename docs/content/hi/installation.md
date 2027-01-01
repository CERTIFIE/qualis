---
title: CLI इंस्टॉल करें
description: qualis कमांड को npm से इंस्टॉल करें, ग्लोबल रूप से या किसी प्रोजेक्ट की डेवलपमेंट निर्भरता के रूप में।
source: 8a214903d49db179
---
## आवश्यकताएँ

- **Node.js 20.19** या नया।
- **git**, अनदेखी की गई फ़ाइलें छोड़ने और नया कोड पहचानने के लिए।
- **.NET SDK 10**, वैकल्पिक: यह [Roslyn नियम पैक](rules/roslyn.html) चालू करता है, यानी C# के लिए Microsoft के एनालाइज़र। इसके बिना भी C# का विश्लेषण होता है (.NET की ज़रूरत नहीं)।

## अपने कंप्यूटर पर इंस्टॉल करें

npm से `qualis` कमांड इंस्टॉल करें:

```bash
npm install --global {{npm-scope}}/qualis{{npm-tag}}
qualis --version
```

पैकेज `{{npm-scope}}/qualis` है और कमांड `qualis`। `.npmrc` या टोकन की ज़रूरत नहीं: पैकेज [npmjs](https://www.npmjs.com/package/{{npm-scope}}/qualis) पर सार्वजनिक हैं। अपडेट करने के लिए वही कमांड फिर चलाएँ; हटाने के लिए: `npm uninstall --global {{npm-scope}}/qualis`।

## या किसी प्रोजेक्ट में जोड़ें

हर डेवलपर और CI को एक ही संस्करण देने के लिए Qualis को डेवलपमेंट निर्भरता के रूप में जोड़ें (आधिकारिक रिलीज़ पर `latest` टैग होता है, बीटा बिल्ड पर `beta` टैग):

```bash tab=npm
npm install --save-dev {{npm-scope}}/qualis{{npm-tag}}
npx qualis analyze
```

```bash tab=pnpm
pnpm add --save-dev {{npm-scope}}/qualis{{npm-tag}}
pnpm qualis analyze
```

## रजिस्ट्री के बिना: रिलीज़ डाउनलोड करना

जब कंप्यूटर npmjs तक नहीं पहुँच सकता, तो रिलीज़ का आर्काइव [GitHub]({{release-url}}) से डाउनलोड करें। इसमें `qualis` कमांड अपनी सभी निर्भरताओं के साथ है। ये दस्तावेज़ Qualis {{version}} के लिए हैं:

{{downloads}}

इसे निकालें और ग्लोबल रूप से इंस्टॉल करें:

```bash
tar -xzf qualis-{{version}}.tar.gz
npm install --global ./qualis-{{version}}
qualis --version
```

Windows पर `.zip` निकालें और निकाले गए फ़ोल्डर पर वही `npm install --global` चलाएँ।

## GitHub Packages से

यही पैकेज [GitHub Packages]({{repo-url}}/packages) पर भी `{{npm-scope}}/qualis`, `{{npm-scope}}/qualis-core`, … के नाम से हैं। GitHub Packages सार्वजनिक पैकेज के लिए भी टोकन माँगता है: `read:packages` स्कोप वाला personal access token (classic) बनाएँ, फिर प्रोजेक्ट की `.npmrc` (या `~/.npmrc`) में npm को बताएँ कि `{{npm-scope}}` पैकेज कहाँ हैं:

```ini title=".npmrc"
{{npm-scope}}:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

स्कोप वाली पंक्ति के कारण npm हर `{{npm-scope}}` पैकेज GitHub Packages से लेता है; ऊपर दिए इंस्टॉल कमांड वही रहते हैं। GitHub Actions में वर्कफ़्लो का अपना `GITHUB_TOKEN` `permissions: packages: read` के साथ काफ़ी है।

## इंस्टॉलेशन जाँचें

```bash
qualis --version
qualis rules
```

`qualis rules` कॉन्फ़िगर किए गए प्लगइन के नियम दिखाता है और बताता है कि हर नियम चालू है या नहीं। अगर Roslyn के नियम न दिखें, तो किसी C# प्रोजेक्ट में `qualis analyze --verbose` चलाएँ: लॉग बताता है कि नियम पैक क्यों छोड़ा गया।

आगे: [रिपॉज़िटरी का विश्लेषण करें](usage.html)। Qualis को उसके सोर्स कोड की कॉपी से चलाने के लिए [योगदान करें](contributing.html#build-from-source) देखें।

## पैकेज

CLI नीचे दिए सभी पैकेज पर निर्भर है, इसलिए उसे इंस्टॉल करने पर ये भी इंस्टॉल हो जाते हैं। सोर्स कोड में इनके नाम `@qualis/*` हैं; npmjs और GitHub Packages पर ये `{{npm-scope}}` स्कोप के अंतर्गत प्रकाशित हैं, और इनकी आपसी निर्भरताएँ npm एलियास हैं, इसलिए कोड अब भी `@qualis/*` आयात करता है।

| पैकेज | प्रकाशित नाम | उद्देश्य |
|---|---|---|
| [`qualis`]({{tree-url}}/packages/cli) | `{{npm-scope}}/qualis` (npmjs पर `qualis` भी) | कमांड लाइन इंटरफ़ेस; साथ आए प्लगइन पर निर्भर। |
| [`@qualis/core`]({{tree-url}}/packages/core) | `{{npm-scope}}/qualis-core` | विश्लेषण इंजन, लाइब्रेरी के रूप में भी उपयोगी (`Analyzer.analyze()`, `ReportWriter.write()`)। |
| [`@qualis/schema`]({{tree-url}}/packages/schema) | `{{npm-scope}}/qualis-schema` | रिपोर्ट, कॉन्फ़िगरेशन और प्लगइन प्रोटोकॉल के JSON Schema और TypeScript टाइप। |
| [`@qualis/plugin-api`]({{tree-url}}/packages/plugin-api) | `{{npm-scope}}/qualis-plugin-api` | [प्लगइन लिखने](plugins.html) के लिए अनुबंध और सहायक फ़ंक्शन। |
| [`@qualis/plugin-typescript`]({{tree-url}}/plugins/typescript) | `{{npm-scope}}/qualis-plugin-typescript` | TypeScript और JavaScript प्लगइन। |
| [`@qualis/plugin-csharp`]({{tree-url}}/plugins/csharp) | `{{npm-scope}}/qualis-plugin-csharp` | C# प्लगइन (tree-sitter, .NET की ज़रूरत नहीं)। |
| [`@qualis/plugin-ruby`]({{tree-url}}/plugins/ruby) | `{{npm-scope}}/qualis-plugin-ruby` | Ruby, ERB और Ruby on Rails का प्लगइन (tree-sitter, Ruby की ज़रूरत नहीं)। |
| [`@qualis/plugin-eslint`]({{tree-url}}/plugins/eslint) | `{{npm-scope}}/qualis-plugin-eslint` | नियम पैक: ESLint और typescript-eslint के अनुशंसित नियम। |
| [`@qualis/plugin-roslyn`]({{tree-url}}/plugins/roslyn) | `{{npm-scope}}/qualis-plugin-roslyn` | नियम पैक: Microsoft .NET कोड विश्लेषण नियम (CA), जिन्हें एक .NET सहायक प्रोग्राम चलाता है। |
| [`@qualis/plugin-rubocop`]({{tree-url}}/plugins/rubocop) | `{{npm-scope}}/qualis-plugin-rubocop` | नियम पैक: RuboCop की जाँचें, जिन्हें इंस्टॉल RuboCop चलाता है। |
| [`@qualis/plugin-brakeman`]({{tree-url}}/plugins/brakeman) | `{{npm-scope}}/qualis-plugin-brakeman` | नियम पैक: Ruby on Rails के लिए Brakeman की सुरक्षा जाँचें, जिन्हें इंस्टॉल Brakeman चलाता है। डिफ़ॉल्ट रूप से चालू नहीं। |
| [`@qualis/ui`]({{tree-url}}/packages/ui) | `{{npm-scope}}/qualis-ui`, `{{ui-image}}` | [Qualis UI](ui-install.html), `qualis-ui` कमांड के साथ और कंटेनर इमेज के रूप में। यह CLI की निर्भरता नहीं है: इसे अलग से इंस्टॉल करें। |
