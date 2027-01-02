---
title: 来源
description: 规则、指标和格式所引用的所有权威来源，以及选择来源的方式。
source: 97b3d0c69d5470e2
---
只有当官方文档描述了某个问题时，Qualis 中才会有检测该问题的规则。本页列出所有来源：规则引用的 {{source-count}} 个页面，以及指标和文件格式所依据的参考资料。

## 如何选择来源

- **权威优先**。弱点目录和标准（MITRE CWE、NIST、IETF RFC、ISO/IEC、OMG）、安全指南（OWASP），以及规则所适用平台的文档（JavaScript 的 MDN、Node.js、.NET 的 Microsoft Learn、TypeScript 手册）。
- **准确的依据**。每个参考资料都指向支持该规则的页面，并尽可能指向具体章节。每个链接都与已发布的页面核对过；当页面不支持某个说法时，会改写规则或使用其他来源。
- **自己的表述**。规则页面概括来源的内容，而不是照抄。
- **封装的分析器**。ESLint 和 Roslyn 规则包中的规则原样运行；每条规则都链接到其维护者的官方页面（eslint.org、typescript-eslint.io、Microsoft Learn），安全性和可靠性规则在有对应 CWE 时也会引用。它们的默认配置以维护者自己的配置为基础：ESLint 和 typescript-eslint 的推荐配置，以及 Microsoft 的 Recommended 分析模式加上 .NET SDK 默认报告为警告的规则。ESLint 规则包还添加了它们关于错误和可读性的其他规则，以及 React 关于 Hook 的两条规则（react.dev）。
- **阈值注明出处**。当数值来自标准时（NIST SP 500-235 中圈复杂度为 10，ISO/IEC 5055 中 7 个参数和每个文件 1000 行），规则会说明；当它是惯例时（质量门禁的默认覆盖率目标、每行开发成本），文档也会说明。

{{sources}}
