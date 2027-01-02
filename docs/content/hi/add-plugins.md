---
title: प्लगइन जोड़ें
description: qualis कमांड के साथ आने वाले प्लगइन, उनके विकल्प, और दूसरे प्लगइन इंस्टॉल और चालू करने का तरीका।
source: 3fa01ea7ce503393
---
प्लगइन Qualis को कोई भाषा सिखाते हैं, या किसी भाषा में नियम जोड़ते हैं। CLI के साथ छह प्लगइन आते हैं, जो इंस्टॉल और डिफ़ॉल्ट रूप से चालू होते हैं: अगर आपका कोड TypeScript, JavaScript, C# या Ruby में है, तो कुछ करने की ज़रूरत नहीं।

## साथ आए प्लगइन

| प्लगइन | प्रकार | किसका विश्लेषण करता है |
|---|---|---|
| `@qualis/plugin-typescript` | भाषा | TypeScript और JavaScript (`.ts .tsx .mts .cts .js .jsx .mjs .cjs`), टाइप की जानकारी के साथ |
| `@qualis/plugin-csharp` | भाषा | C# (`.cs`) और Razor पेज का मार्कअप (`.cshtml .razor`), tree-sitter से: .NET की ज़रूरत नहीं |
| `@qualis/plugin-ruby` | भाषा | Ruby (`.rb .rake .gemspec .ru`) और ERB टेम्पलेट (`.erb`), tree-sitter से: Ruby की ज़रूरत नहीं। इसके Ruby on Rails के नियम वहाँ चलते हैं जहाँ प्रोजेक्ट Rails का उपयोग करता है |
| `@qualis/plugin-eslint` | नियम पैक | TypeScript और JavaScript में ESLint और typescript-eslint के अनुशंसित नियम, ग़लतियों और पठनीयता के बारे में उनके कुछ और नियम, और हुक के बारे में React के नियम जोड़ता है |
| `@qualis/plugin-roslyn` | नियम पैक | C# में Microsoft .NET कोड विश्लेषण नियम (CA) जोड़ता है; .NET SDK 10 चाहिए |
| `@qualis/plugin-rubocop` | नियम पैक | Ruby में RuboCop की त्रुटि, सुरक्षा, Ruby on Rails और प्रदर्शन से जुड़ी जाँचें जोड़ता है; [RuboCop](#the-tools-for-ruby) चाहिए |
| `@qualis/plugin-brakeman` | नियम पैक | Ruby on Rails एप्लिकेशन में Brakeman की सुरक्षा जाँचें जोड़ता है; **डिफ़ॉल्ट रूप से चालू नहीं**, [Brakeman](#the-tools-for-ruby) चाहिए |

**भाषा** प्लगइन अपने एक्सटेंशन वाली फ़ाइलें सँभालता है और उन्हें मापता है; **नियम पैक** किसी मौजूदा एनालाइज़र के नियम भाषा प्लगइन की फ़ाइलों में जोड़ता है। हर प्लगइन के नियम [नियम](rules/index.html) में हैं। अपना प्लगइन लिखने के लिए [प्लगइन लिखें](plugins.html) और उसके ट्यूटोरियल देखें।

## प्लगइन जोड़ना

**चरण 1.** अगर प्लगइन npm पैकेज है, तो उसे रिपॉज़िटरी में इंस्टॉल करें:

```bash
npm install --save-dev qualis-plugin-yaml   # example name of a plugin published on npm
```

प्लगइन डिस्क पर मौजूद कोई भी प्रोग्राम हो सकता है, किसी भी भाषा में लिखा हुआ: तब npm से कुछ इंस्टॉल नहीं करना होता।

**चरण 2.** इसे `qualis.config.json` में सूचीबद्ध करें। `plugins` सूची डिफ़ॉल्ट सूची की **जगह लेती है**, इसलिए साथ आए वे प्लगइन भी लिखें जो आप रखना चाहते हैं:

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-typescript",
    "@qualis/plugin-eslint",
    "qualis-plugin-yaml",
    { "command": "python3", "args": ["tools/qualis_python.py"] }
  ]
}
```

हर प्रविष्टि एक पैकेज का नाम, विकल्पों वाला पैकेज (`{ "module": "…", "options": { … } }`), या वह कमांड होती है जो अलग प्रोग्राम के रूप में चलने वाला प्लगइन शुरू करता है (`{ "command": "…", "args": [ … ], "options": { … } }`)। पैकेज के नाम CLI के इंस्टॉलेशन से खोजे जाते हैं, जहाँ साथ आए प्लगइन हैं। पथ से बताए गए मॉड्यूल, कमांड और केवल रिपॉज़िटरी में इंस्टॉल किए गए पैकेज प्रोजेक्ट का कोड हैं: वे तभी लोड होते हैं जब प्रोजेक्ट भरोसेमंद हो (`qualis analyze --trust`, `QUALIS_TRUST=1`, या टर्मिनल पर Qualis के पूछने पर हाँ), और तब पहले प्रोजेक्ट के `node_modules` में खोजा जाता है। [सुरक्षा मॉडल](security.html) देखें।

**चरण 3.** परिणाम जाँचें:

```bash
qualis rules
```

यह कॉन्फ़िगर किए गए प्लगइन के नियम दिखाता है और बताता है कि हर नियम चालू है या नहीं। फिर हमेशा की तरह `qualis analyze` चलाएँ।

## प्लगइन के विकल्प

| प्लगइन | विकल्प |
|---|---|
| `@qualis/plugin-typescript` | `tsconfig`: TypeScript कॉन्फ़िगरेशन का पथ (डिफ़ॉल्ट `tsconfig.json`)। `typeCheck`: `false` टाइप पर आधारित नियम बंद करता है। |
| `@qualis/plugin-ruby` | `rails`: `true` या `false` हर फ़ाइल में Ruby on Rails के नियम चालू या बंद करता है। डिफ़ॉल्ट रूप से वे तब चलते हैं जब फ़ाइल के फ़ोल्डर या उससे ऊपर के किसी फ़ोल्डर का `Gemfile`, `Gemfile.lock`, `gems.rb`, `gems.locked` या `*.gemspec` `rails` या `railties` का नाम लेता है, और तब जब प्रोजेक्ट में इनमें से कोई फ़ाइल नहीं है। |
| `@qualis/plugin-eslint` | `typeChecked`: typescript-eslint के टाइप पर आधारित नियम चलाएँ (डिफ़ॉल्ट: जब प्रोजेक्ट के रूट में `tsconfig.json` मौजूद हो)। `dependencyCheck`: `false` अनुपस्थित निर्भरताओं की जाँच बंद करता है (नीचे देखें)। |
| `@qualis/plugin-roslyn` | `solution` या `projects`: क्या लोड करना है (डिफ़ॉल्ट: रूट में मौजूद `.slnx`/`.sln`, नहीं तो हर `.csproj`)। `restore`: `false` उन प्रोजेक्ट का स्वचालित `dotnet restore` छोड़ देता है जो कभी रिस्टोर नहीं हुए (रिस्टोर 10 मिनट बाद रुक जाता है)। `timeoutMinutes`: पूरा विश्लेषण कितनी देर चल सकता है (डिफ़ॉल्ट 30); लोड होने वाली चीज़ें विश्लेषित फ़ोल्डर के अंदर होनी चाहिए। |
| `@qualis/plugin-rubocop` | `timeoutMinutes`: RuboCop कितनी देर चल सकता है (डिफ़ॉल्ट 10)। |
| `@qualis/plugin-brakeman` | `confidence`: Brakeman को कितना निश्चित होना चाहिए, `high`, `medium` (डिफ़ॉल्ट) या `weak`। `timeoutMinutes`: हर एप्लिकेशन पर वह कितनी देर चल सकता है (डिफ़ॉल्ट 15)। |

```json title="qualis.config.json"
{
  "plugins": [
    { "module": "@qualis/plugin-typescript", "options": { "tsconfig": "tsconfig.app.json" } },
    "@qualis/plugin-csharp"
  ]
}
```

## Ruby के टूल

Ruby के पैक मशीन पर इंस्टॉल टूल चलाते हैं, जिसे `PATH` के फ़ोल्डरों में खोजा जाता है:

```bash
gem install rubocop rubocop-rails rubocop-performance
gem install brakeman
```

- **RuboCop** 1.72 या बाद का। वह या उसका कोई एक्सटेंशन न हो, तो एक चेतावनी यह बताती है और बाकी नियम चलते हैं। कोड की शैली की जाँचें शामिल नहीं हैं। जो जाँचें `@qualis/plugin-ruby` के किसी नियम वाली ही समस्या खोजती हैं, वे शुरू में बंद रहती हैं; किसी एक को चालू करने पर वह उस नियम की जगह लेती है।
- **Brakeman** अनुरोध के डेटा को एप्लिकेशन में कंट्रोलर से क्वेरी या पेज तक ट्रैक करता है। यह [गैर-व्यावसायिक उपयोग के लिए मुफ़्त](https://github.com/presidentbeef/brakeman) है और Qualis का हिस्सा नहीं है: देख लें कि इसका लाइसेंस आपके लिए ठीक है, इसे इंस्टॉल करें और प्लगइन को सूची में जोड़ें।

```json title="qualis.config.json"
{
  "plugins": [
    "@qualis/plugin-ruby",
    "@qualis/plugin-rubocop",
    { "module": "@qualis/plugin-brakeman", "options": { "confidence": "high" } }
  ]
}
```

दोनों में से कोई टूल अपना कॉन्फ़िगरेशन विश्लेषित प्रोजेक्ट से नहीं पढ़ता, क्योंकि `.rubocop.yml` और `config/brakeman.yml` लोड किए जाने वाले कोड का नाम ले सकते हैं: नियमों को `qualis.config.json` में चालू और बंद करें। `# rubocop:disable` टिप्पणियाँ और `config/brakeman.ignore` में स्वीकार की गई चेतावनियाँ मानी जाती हैं। प्रोजेक्ट का कॉन्फ़िगरेशन इस्तेमाल करने के लिए टूल को ख़ुद चलाएँ और [उसकी रिपोर्ट आयात करें](external-issues.html)।

## पहले निर्भरताएँ इंस्टॉल करें

टाइप पर आधारित नियमों को कोड द्वारा आयात किए गए पैकेज के टाइप चाहिए। JavaScript या TypeScript प्रोजेक्ट का विश्लेषण उसकी निर्भरताएँ इंस्टॉल करने के **बाद** करें (`npm ci`, `pnpm install`): इनके बिना हर आयातित मान का टाइप `any` होता है, और `ts-no-unsafe-call` या `ts-no-unsafe-member-access` जैसे नियम साफ़ कोड पर भी हज़ारों समस्याएँ बताएँगे।

ESLint प्लगइन विश्लेषण से पहले इसकी जाँच करता है। जब आयातित पैकेज या कोड के लिए ज़रूरी टाइप (Node.js कोड के लिए `@types/node`, `tsconfig.json` के `types`) नहीं मिलते, तो यह उनके नाम के साथ एक चेतावनी लिखता है और `any` टाइप वाले मान बताने वाले नियम छोड़ देता है (`ts-no-unsafe-*`, `ts-no-redundant-type-constituents`, `ts-restrict-template-expressions` और कुछ अन्य)। बाकी नियम हमेशा की तरह चलते हैं। उन नियमों को वापस पाने के लिए निर्भरताएँ इंस्टॉल करें और फिर से विश्लेषण करें। एलियास को पैकेज नहीं समझा जाता: हर फ़ाइल को उस सबसे नज़दीकी `tsconfig.json` के साथ देखा जाता है जिसमें वह शामिल है, साथ में उसके `extends` और `references` के साथ।

## दूसरे टूल के परिणाम

जो लिंटर आप पहले से चलाते हैं, उनके परिणाम (SARIF या ESLint JSON) आयात करने के लिए प्लगइन नहीं चाहिए: [बाहरी समस्याएँ](external-issues.html) देखें। अपना प्लगइन लिखने के लिए [प्लगइन लिखें](plugins.html) देखें।
