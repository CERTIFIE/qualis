---
title: 新代码
description: Qualis 如何判断哪些行是新的，以及在这些行上度量什么。
source: 75193f25309c753a
---
新代码是自参考以来**新增或更改**的每一行，包括工作树中尚未提交的更改。git 尚未跟踪的文件整个都是新的。被删除的行不是新代码。

## 选择参考

| `newCode.reference` | 行为 |
|---|---|
| `"auto"`（默认） | 在拉取请求中，使用 CI 变量给出的目标分支（`GITHUB_BASE_REF`、`SYSTEM_PULLREQUEST_TARGETBRANCH`、`CI_MERGE_REQUEST_TARGET_BRANCH_NAME`）。否则使用默认分支：`origin/HEAD`，然后依次是 `origin/main`、`origin/master`、`main`、`master`。如果 `origin/HEAD` 与 `HEAD` 没有共同的提交（例如历史被重写之后），则使用其余分支中第一个有共同提交的分支。在默认分支本身上没有新代码。 |
| `"origin/main"`、标签或提交 | 与此参考进行比较。如果它不存在，分析会以退出代码 2 失败。 |
| `null` | 关闭新代码检测。 |

Qualis 与 `HEAD` 和参考的**合并基**（merge base）进行比较（`git merge-base`），因此在创建分支之后加入目标分支的提交不算作新代码。

## CI 中的检出

新代码需要参考分支以及足够的历史来找到合并基。许多 CI 检出是**浅克隆**（`actions/checkout` 默认只获取一个提交），两者都缺。这时 Qualis 无法判断哪些行是新的：它会在警告中说明（`New code cannot be determined: …`），把原因记录在报告的 `analysis.newCodeStatus` 中，质量门禁的新代码条件则没有数据（请参阅[没有数据](quality-gate.html#no-data)）。可检测到的情况：

- CI 变量所指的目标分支不在克隆中；
- `HEAD` 和参考在克隆中没有共同的提交（历史被 `--depth` 截断）；
- 只包含 `main` 或 `master` 以外单个分支的浅克隆，其中 `origin/HEAD` 指向所克隆的分支本身；
- 项目不在 git 工作树中。

请获取完整历史（`fetch-depth: 0` 配合 `actions/checkout`，Azure DevOps 上为 `fetchDepth: 0`，或 `git fetch --unshallow`），或显式设置 `newCode.reference`。使用 `--strict` 运行，这样有问题的检出会使门禁不通过，而不是未经检查就放行。

## 度量的内容

| 度量 | 含义 |
|---|---|
| 行数、代码行数 | 新增或更改的行，以及其中包含代码的行。 |
| 问题 | 首行为新行的问题（报告中的 `isNew: true`）。 |
| 评级、债务 | 根据新问题和新代码行计算。 |
| 覆盖率 | 覆盖率报告所涉及的新行的覆盖率。 |
| 重复 | 属于重复块的新行。 |

## 稳定的问题

每个问题都有一个指纹，由规则、文件、问题所在行的文本以及它在相同行中的次序构成。在问题上方插入无关的行时，其 id 保持不变，因此查看器可以在多次分析之间跟踪问题。
