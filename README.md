# agent-guardrails

面向 **Orca + 多 AI 协作**（兼容 Web / Vue + React Native / 独立游戏 / 通用仓库）的轻量工程护栏 Skill 与零依赖模板包。

把带 AI 干活最容易踩的 4 个坑，变成自动把关的机械规矩：
1. **防吹牛交付**：`preflight` / `delivery` 强校验提交 SHA 与真实 PNG 截图证据（支持 Orca 浏览器 Web 截图 + `adb` / `simctl` App 模拟器截图）；
2. **防改 A 坏 B**：零依赖 `scripts/check.mjs` 一键跑单测、类型检查、术语禁用词、文档死链与跨端边界扫描；
3. **防多人/多 AI 撞车**：`.githooks/` 锁死主目录与 `main` 分支，强制独立 Git Worktree 开发；`orca.yaml` 自动配好钩子与启动标签页；
4. **防每次新开对话从头教规矩**：10 行极简 `AGENTS.md` 索引 + `GLOSSARY.md` 术语表 + `Ship / Show / Ask` PR 模板与 CI。

---

## 一键安装到任意项目

```bash
npx skills add cysliencecy/agent-guardrails
```

安装完成后，在目标项目里直接告诉 AI：

> 请按 `project-guardrails` Skill，扫描当前仓库结构（不要移动我现有的业务代码目录），先给我看适配方案，确认后帮我装好工程护栏并跑通 `node scripts/check.mjs`。

---

## 包含内容

```text
skills/project-guardrails/
├── SKILL.md                               # 核心 Skill 装配指南
└── templates/
    ├── AGENTS.md                          # 10 行 AI 入职一页纸
    ├── GLOSSARY.md                        # 统一业务术语与 _Avoid_ 禁用词模板
    ├── CODING_STANDARDS.md                # 非机械代码审查品味规则
    ├── orca.yaml                          # Orca Worktree 自动初始化与标签页
    ├── githooks/
    │   ├── pre-commit                     # 拦截 main/主工作区直提交并运行 check.mjs
    │   ├── pre-push                       # 拦截直推 origin/main
    │   └── post-checkout                  # 主工作区切离 main 告警
    ├── github/
    │   ├── pull_request_template.md       # Summary / Evidence / Merge Danger (Ship/Show/Ask)
    │   └── workflows/ci.yml               # GitHub Actions 复跑 check 与 PR 模板校验
    └── scripts/
        ├── check.mjs                      # 零依赖一键体检脚本（按 CONFIG 区块适配）
        ├── check-pr-policy.mjs            # PR 结构与关注路径温和提醒校验
        └── agent-gate.mjs                 # 开工预检与 PR 交付 SHA/真 PNG 核验（跨平台）
```
