# AGENTS.md

- **业务术语与决策**：探索或改动业务规则前，先查根目录 `GLOSSARY.md`（避开 `_Avoid_` 禁用词）与 `docs/adr/`。
- **架构与跨端边界**：共用纯业务规则与类型放在共享目录（禁止引用 `window`/`document` 或端侧 UI 框架）；Web 端与 App 端禁止互相跨目录引用。
- **分支与 Worktree**：主工作区始终锁定 `main`（`.githooks/` 强制拦截在主工作区或 `main` 提交与直推），所有新任务通过独立 Git Worktree 开发。
- **开工与交付门禁**：开工运行 `npm run preflight`（纯后端或无浏览器任务可加 `--no-browser`），提交前运行 `npm run check`，PR 交付前运行 `npm run delivery -- <PR编号> <清单路径> <验收项...>`，仅 `passed` 放行。
- **代码审查**：Review 阶段对照 `CODING_STANDARDS.md` 检查非机械类规则；PR 遵循 `.github/pull_request_template.md` 并标注 `Ship / Show / Ask`。
