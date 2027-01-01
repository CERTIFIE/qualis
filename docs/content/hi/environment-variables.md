---
title: एनवायरनमेंट वेरिएबल
description: डिप्लॉय से पहले उन एनवायरनमेंट वेरिएबल की सूची बनाता है जिन्हें कोड पढ़ता है, और उनकी भी जिन्हें नया कोड जोड़ता है।
source: f4ba1478b837d8ff
---
डिप्लॉय इसलिए विफल हो सकता है कि कोड जिस वेरिएबल को पढ़ता है, उसका नए एनवायरनमेंट में कोई मान नहीं है। `qualis analyze` उन सबकी सूची देता है, ताकि आप डिप्लॉय से पहले उन्हें जाँच सकें।

```text title="Terminal"
Environment variables  3 read by the code, 1 added by the new code
  Make sure that they all have a value in the environment you deploy to.
  No default in the code
        DATABASE_URL  src/db.ts:3 (+1)
    new MAIL_API_KEY  src/mail.ts:8
  With a default in the code
        PORT          src/main.ts:2
```

वेब UI का **एनवायरनमेंट** टैब यही सूची हर जगह के लिंक के साथ दिखाता है, और **नाम कॉपी करें** इसे `.env` फ़ाइल के लिए `NAME=` पंक्तियों के रूप में कॉपी करता है। स्क्रिप्ट के लिए यह `qualis result --json` में है। यह सूची न क्वालिटी गेट बदलती है, न एग्ज़िट कोड।

## सूची में क्या होता है

- **No default in the code** (कोई डिफ़ॉल्ट मान नहीं): कम से कम एक जगह वेरिएबल को यह बताए बिना पढ़ती है कि उसके न होने पर क्या इस्तेमाल हो। खाली टेक्स्ट (`?? ""`) और त्रुटि डिफ़ॉल्ट मान नहीं हैं।
- **With a default in the code** (डिफ़ॉल्ट मान के साथ): हर जगह एक मान है, जैसे `process.env.PORT ?? "3000"` में। जाँचें कि वह उस एनवायरनमेंट के लिए सही है जहाँ आप डिप्लॉय करते हैं।
- **new** (नया): वेरिएबल को [नया कोड](new-code.html) जोड़ता है। जिसे नया कोड केवल दूसरी जगह ले जाता है, या एक और जगह पढ़ता है, वह नया नहीं है।

[सॉल्यूशन](several-projects.html) में सारांश सभी प्रोजेक्ट के वेरिएबल एक साथ दिखाता है, और हर प्रोजेक्ट की रिपोर्ट में उसके अपने होते हैं।

## वे कहाँ खोजे जाते हैं

फ़ाइलें [कॉन्फ़िगरेशन](configuration.html#files) (`include`, `exclude`) की होती हैं, टेस्ट कोड को छोड़कर। भाषाओं के लिए प्लगइन की ज़रूरत नहीं।

| भाषा या फ़ाइल | क्या पहचाना जाता है |
| --- | --- |
| JavaScript, TypeScript, Vue, Svelte, Astro | `process.env.NAME`, `process.env["NAME"]`, `const { NAME } = process.env`, `import.meta.env.NAME`, `Bun.env.NAME`, `Deno.env.get("NAME")` |
| C# | `Environment.GetEnvironmentVariable("NAME")` |
| Python | `os.environ["NAME"]`, `os.environ.get("NAME")`, `os.getenv("NAME")` |
| Java, Kotlin, Scala, Groovy | `System.getenv("NAME")` |
| Go | `os.Getenv("NAME")`, `os.LookupEnv("NAME")` |
| Ruby | `ENV["NAME"]`, `ENV.fetch("NAME")` |
| PHP | `getenv("NAME")`, `env("NAME")`, `$_ENV["NAME"]` |
| Rust | `env::var("NAME")` |
| `.env.example`, `.env.sample`, `.env.template`, `.env.dist` | `NAME=` पंक्तियाँ (केवल नाम) |
| `compose.yml`, `docker-compose.yml` | `$NAME`, `${NAME}`, `${NAME:-default}` |

## नाम, मान कभी नहीं

रिपोर्ट में हर वेरिएबल का नाम और उसे पढ़ने वाली जगहें होती हैं। मान, डिफ़ॉल्ट मान और `.env.example` के मान भी, उसमें कभी नहीं जाते, और Qualis आपके कंप्यूटर के वेरिएबल नहीं देखता। `.env` फ़ाइलें नहीं पढ़ी जातीं।

## सीमाएँ

- कोड जिस नाम की गणना करता है, या किसी लाइब्रेरी को दिया गया पूरा एनवायरनमेंट (`schema.parse(process.env)`), सूची में नहीं आ सकता: ऐसी जगहें अलग दिखाई जाती हैं, ताकि आप खुद जाँचें। वेरिएबल `.env.example` में लिखें, तो वे वहाँ मिल जाएँगे।
- जो कॉन्फ़िगरेशन कोई फ़्रेमवर्क अपने आप वेरिएबल से जोड़ता है, जैसे .NET में `appsettings.json` की कुंजियाँ, वह सूची में नहीं होता।
- डिपेंडेंसी जिन वेरिएबल को पढ़ती हैं, वे सूची में नहीं होते।
- सिस्टम, टर्मिनल या पाइपलाइन के दिए वेरिएबल, जैसे `PATH`, `HOME` या `CI`, छोड़ दिए जाते हैं।
