---
name: project-guardrails
description: >-
  Bootstrap lightweight, zero-dependency AI-agent engineering guardrails in any
  repository (Web, Vue + React Native, Node/TS, or game projects): AGENTS.md,
  GLOSSARY.md forbidden-term scanning, Git Worktree hooks locking main,
  one-command check.mjs, Ship/Show/Ask PR policy CI, orca.yaml, and real
  screenshot/SHA preflight & delivery gates (agent-gate.mjs).
---

# Project Guardrails

为新项目或已有项目装配一套轻量、零第三方依赖的 **AI 协作工程护栏**。

## 何时使用

- 用户要求为当前仓库搭建 AI 协作规范、提交前机械检查、Worktree 锁 `main` 钩子、PR 模板 CI 或真机截图验收门禁时；
- 用户提到 `project-guardrails`、`agent-guardrails`、搭建工程护栏、或移植跨端校验脚本时。

## 核心铁律

1. **绝不擅自搬动用户现有的业务代码目录**：先扫描目标仓库现有布局，再把 `templates/` 中的路径配置适配到实际目录。
2. **先展示适配计划，获用户确认后再写入文件**（并在独立 Git Worktree 分支上落地，不直接改脏 `main`）。
3. **跨平台兼容（Windows / macOS / Linux）**：不要在单测或脚本里假设 POSIX `#!/bin/sh` 可直接由 Node `spawnSync` 执行；测试桩统一使用 Node 脚本或平台兼容包装。

## 装配流程

### 第 1 步：探查目标仓库（只读）

检查以下信息：
- 仓库根目录结构（是否 Monorepo，前端/App/共享目录的实际路径）；
- 包管理器（`pnpm` / `npm` / `yarn` / 无）与 Node 版本要求（`agent-gate.mjs` 需要 Node 22+）；
- 现有测试、类型检查、Lint 与开发启动命令（`package.json`）；
- 已有文档（是否已有 `AGENTS.md`、`GLOSSARY.md`、`.github/`、`.githooks/`、`orca.yaml` —— 有则增量合并，不粗暴覆盖）。

### 第 2 步：向用户确认适配方案

简洁列出拟新增/修改的文件清单与 `scripts/check.mjs` 的检查项（例如：共用逻辑单测、Vue/RN 类型检查、跨端防互相引用规则、术语禁用词与文档死链），请用户确认。

### 第 3 步：按模板写入并适配

从本 Skill 目录下的 `templates/` 复制并按目标仓库定制：

1. **协作与术语文档**
   - `templates/AGENTS.md` → 仓库根目录 `AGENTS.md`（控制在 10–15 行，仅作索引指针）；
   - `templates/GLOSSARY.md` → 仓库根目录 `GLOSSARY.md`（填入该项目 5–10 个核心业务词及 `_Avoid_` 禁用词）；
   - `templates/CODING_STANDARDS.md` → 仓库根目录 `CODING_STANDARDS.md`（只写脚本无法自动检查的人工审查项）。
2. **Git Worktree 锁主干钩子与 Orca 配置**
   - `templates/githooks/{pre-commit,pre-push,post-checkout}` → `.githooks/`（POSIX 环境加执行权限，并执行 `git config core.hooksPath .githooks`）；
   - `templates/orca.yaml` → `orca.yaml`（把启动命令改为项目实际的 Web/App/Check 命令）。
3. **PR 模板与 GitHub Actions CI**
   - `templates/github/pull_request_template.md` → `.github/pull_request_template.md`；
   - `templates/github/workflows/ci.yml` → `.github/workflows/ci.yml`；
   - `templates/scripts/check-pr-policy.mjs` → `scripts/check-pr-policy.mjs`（按项目调整 `WATCH_PREFIXES` / `WATCH_FILES`）。
4. **一键体检与交付门禁脚本**
   - `templates/scripts/check.mjs` → `scripts/check.mjs`（仅需调整文件顶部 `CONFIG` 区块的目录、测试/类型检查命令和跨端禁止引用规则）；
   - `templates/scripts/agent-gate.mjs` → `scripts/agent-gate.mjs`；
   - 在 `package.json` 的 `scripts` 中补齐：
     ```json
     {
       "check": "node scripts/check.mjs",
       "preflight": "node scripts/agent-gate.mjs preflight",
       "delivery": "node scripts/agent-gate.mjs delivery"
     }
     ```

### 第 4 步：真机截图验收接法（Web + App 指南）

- **Web 端（含桌面与 H5 视口）**：使用 Orca 浏览器打开本地开发页 → `orca eval` 核对核心交互与控制台零报错 → `orca screenshot --page <pageId> --json` 保存 PNG；
- **App 端（React Native / Flutter / 原生）**：
  - Android 模拟器/真机：`adb exec-out screencap -p > proof-android.png`
  - iOS 模拟器（macOS）：`xcrun simctl io booted screenshot proof-ios.png`
- 将 `sha` 与各验收项证据路径（日志或 PNG 截图）写入 `proof.json`，推送 PR 且 CI 绿灯后运行：
  ```bash
  npm run delivery -- <PR编号> <proof.json路径> <验收项1> <验收项2>
  ```
  脚本会自动核验本地/远端/PR/清单四处 SHA 一致、PNG 数据块与像素流真实有效、且 CI `check` 与 `pr-policy` 同次运行通过。

### 第 5 步：验证闭环

运行 `node scripts/check.mjs`，确认全部步骤通过后再提交并提 PR。
