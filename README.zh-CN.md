# Conductor

**[在线体验](https://day7post.github.io/multi-ai-conductor/)** · 点击 Load demo 载入虚构数据，体验验收门禁。

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >= 18](https://img.shields.io/badge/node-%3E%3D18-brightgreen.svg)](https://nodejs.org/)
[![Zero dependencies](https://img.shields.io/badge/dependencies-zero-success.svg)](#快速开始)
[![Tests](https://img.shields.io/badge/tests-node%3Atest-informational.svg)](#运行测试)

**一份规格，多个 AI，验收通过才发布。**

Conductor 是一个本地优先、零后端的多 AI 编排与验收工作台。一位人类「指挥」
只写一次任务规格，生成分发给多个 AI 的提示词，带出处地收集它们的产出，
并排比较，跑一遍验收清单，全部通过后才解锁「发布」。全部功能都在一个
HTML 文件加一个 Node CLI 里：无账号、无服务器、无追踪，数据只留在你的
浏览器（localStorage）或本地文件中。

[English](README.md)

## 痛点

并行用多个 AI 听起来很美，真做起来全是摩擦：

- 同一个任务要在三个对话里各打一遍，三份说法悄悄漂移——约束不同，
  「做完」的标准也不同。
- 产出散落在各个标签页里。一周后你根本想不起哪份是哪个 AI 写的、
  用的是哪版提示词、原对话在哪。
- 两个 AI 交回几乎一模一样的东西（撞题），你发布之后才发现。
- 「看起来不错」代替了验收。没人对照标准逐项检查，没人扫一遍隐私，
  没人验证它真的能跑。

这些问题不需要一个平台、一个账号或一份订阅。它需要的只是一份规格、
自动生成的提示词、出处记录、撞题检测和一道发布门禁。这就是 Conductor。

## 功能

- **规格只写一次** —— 标题、目标、约束、验收标准，以及要分发的
  Agent（名称 + 角色）。
- **分发提示词** —— 为每个 Agent 生成完整、可直接复制的提示词：目标、
  约束、标准对所有人一致，角色各异，并固定输出格式（总结 / 交付物 /
  自检 / 待确认问题）。
- **带出处收集** —— 每份产出都保留 Agent、时间、可选的来源链接和
  稳定的内容指纹。
- **并排比较 + 撞题检测** —— 产出并排展示；高度相似（token Jaccard
  相似度 ≥ 0.85）的一对会被提前标出。
- **验收门禁** —— 你的验收标准加上内置检查（测试通过、隐私扫描、
  格式检查）。全部勾完之前，发布按钮一直锁定。
- **Markdown 报告** —— 整轮运行导出为一份文档：规格、Agent、产出、
  撞题警告、清单、发布状态、出处日志。
- **本地优先、可离线** —— 单个 HTML 文件、零外部请求，`file://` 直接
  打开。深浅色主题并跟随系统，响应式，键盘友好，触控目标 ≥ 44px。
- **零依赖 CLI** —— 同一套核心逻辑，终端里也能用。

## 工作原理

```mermaid
flowchart LR
    A[Spec 规格<br/>标题 · 目标 · 约束<br/>验收 · Agents] --> B[Dispatch 分发<br/>每个 Agent 一份提示词]
    B --> C1[AI 1]
    B --> C2[AI 2]
    B --> C3[AI 3]
    C1 --> D[Collect 收集<br/>产出 + 出处]
    C2 --> D
    C3 --> D
    D --> E[Compare 比较<br/>并排 + 撞题警告]
    E --> F{Accept 验收<br/>清单全过?}
    F -- 否 --> B
    F -- 是 --> G[Publish 发布<br/>Markdown 报告]
```

Web 应用（`index.html`）与 CLI（`tools/conductor.mjs`）共享同一套纯逻辑
核心（`src/core.mjs`）：规格校验、提示词生成、内容指纹、撞题检测、
清单/门禁逻辑和报告导出。HTML 文件内联了一份该核心的镜像，从而保持
单文件自包含。

## 截图

> 占位说明：截图暂未提交到仓库，因此没有任何坏链。截取方法：打开
> `index.html`，点 **Load demo**，在深浅两种主题下分别截 Compare 页签
> （能看到撞题警告）和 Accept 页签（发布门禁）。

## 快速开始

### Web 应用（免安装）

用任意现代浏览器打开 `index.html`——双击即可，或：

```sh
open index.html        # macOS
xdg-open index.html    # Linux
```

点 **Load demo** 用虚构数据体验，或写你自己的规格。状态保存在
localStorage 的 `conductor-state-v1` 键下；**Reset** 可清空。

### CLI

需要 Node.js ≥ 18，无任何依赖要装。

```sh
# 校验规格，并打印每个 Agent 的分发提示词
node tools/conductor.mjs init examples/demo-spec.json

# 只打印某个 Agent 的提示词
node tools/conductor.mjs prompt examples/demo-spec.json Atlas

# 打印已保存状态（{spec, outputs, checklist, log}）的 Markdown 报告
node tools/conductor.mjs report path/to/state.json

node tools/conductor.mjs --help
```

### 运行测试

```sh
node --test
```

## 这套流程如何对应真实的多 AI 协作

1. **Spec** —— 像给团队派活一样写任务：目标、约束、评判标准。给每个
   AI 分角色（调研、写作、评审……），而不是让每个 AI 什么都做。
2. **Dispatch** —— 把生成的提示词分别粘进各 AI 的对话。所有人基于同一
   份规格工作，只有角色不同。
3. **Collect** —— 把回复连同来源链接粘回来。出处在收集当下就记好，
   不用事后考古。
4. **Compare** —— 并排阅读。若撞题警告亮起，说明两个 AI 收敛到了同一
   答案：二选一，或用更锋利的角色重新分发。
5. **Accept** —— 对照选定的交付物逐项核验收标准，跑内置检查（测试 /
   隐私扫描 / 格式），全过才发布。
6. **Report** —— 导出整轮运行的 Markdown 记录，存进笔记、仓库或发给团队。

## 隐私

本地优先是设计前提：无账号、无服务器、无统计、零外部请求——Web 应用
不发出任何网络调用，完全离线可用。你的规格与产出只存在浏览器的
localStorage 或你自己掌控的文件里。内置的隐私扫描清单项提醒你：发布
内容里不要带真实姓名、邮箱、账号和密钥；仓库自带的演示数据全部为虚构。

## 仓库结构

```
conductor/
├── index.html            # 单文件 Web 应用（内联 CSS+JS，无 CDN，file:// 离线可用）
├── src/core.mjs          # CLI 与测试共享的纯逻辑（index.html 内有镜像）
├── tools/conductor.mjs   # Node CLI：init / prompt / report
├── tests/core.test.mjs   # 核心逻辑的 node --test 测试套件
├── examples/demo-spec.json
├── README.md / README.zh-CN.md
├── CHANGELOG.md
└── LICENSE
```

## 路线图

- [ ] Web UI 里导入/导出运行状态 JSON（CLI 已可读取）
- [ ] Compare 里逐份产出的 diff 视图
- [ ] 撞题阈值可配置
- [ ] localStorage 里保存多轮运行并可切换
- [ ] 按角色的提示词模板（代码、设计、调研、写作）

## 参与贡献

欢迎提 Issue 和 PR。请守住硬约束：零依赖、无网络调用、无 CDN、演示
数据只用虚构内容、`node --test` 全绿。若修改 `src/core.mjs`，请同步
`index.html` 里的镜像（搜索 `core logic mirrored from src/core.mjs`）。

## 许可证

[MIT](LICENSE)

### 验收完整性

新增或删除产出会重置验收清单，避免旧验收误放行改变后的任务。至少收集一份产出才可标记发布；Markdown 报告完整保留每份产出原文。原本地输出和日志不变，旧版本验收状态需重新确认一次。来源链接只允许 HTTP(S)。
