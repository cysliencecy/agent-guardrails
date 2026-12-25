import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];

/**
 * 按目标项目实际目录与命令微调下方 CONFIG 即可。
 * 示例默认兼容通用 JS/TS、Web + App (如 Vue + React Native) 与 Monorepo 结构。
 */
const CONFIG = {
  // 1. 需串联执行的测试 / 类型检查命令（[显示名, 命令, 参数数组]）
  //    如无测试目录时留空或填入如 ["Vue 类型检查", "pnpm", ["--filter", "web", "typecheck"]]
  commands: [
    // ["单元测试", process.execPath, ["--test"]],
  ],
  // 2. 参与 GLOSSARY.md 禁用词扫描的源码与文档目录（不存在的目录会自动跳过）
  codeDirs: ["src", "packages", "apps"],
  docDirs: ["docs"],
  codeExts: [".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".vue", ".css", ".html"],
  // 3. 跨端与纯逻辑边界规则：[{ name, dirs, forbid, reason }]
  boundaryRules: [
    {
      name: "pure-shared",
      dirs: ["packages/shared", "packages/core", "src/core"],
      forbid: /\b(window|document|localStorage)\b|from\s+["'](?:vue|react-native)["']/,
      reason: "共享纯逻辑层禁止引用浏览器全局对象或端侧框架",
    },
    {
      name: "no-cross-app",
      dirs: ["apps/web"],
      forbid: /apps\/mobile|from\s+["']react-native["']/,
      reason: "Web 端禁止跨目录引用 App 端代码或 react-native",
    },
    {
      name: "no-cross-web",
      dirs: ["apps/mobile"],
      forbid: /apps\/web|from\s+["']vue["']/,
      reason: "App 端禁止跨目录引用 Web 端代码或 vue",
    },
  ],
};

function fail(scope, message) {
  failures.push(`[${scope}] ${message}`);
}

function walk(dir, exts) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (["node_modules", ".git", "dist", "build", ".next", ".nuxt"].includes(entry.name)) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full, exts));
    else if (!exts || exts.includes(path.extname(entry.name))) out.push(full);
  }
  return out;
}

function rel(file) {
  return path.relative(root, file).replace(/\\/g, "/");
}

function parseAvoidTerms() {
  const file = path.join(root, "GLOSSARY.md");
  if (!fs.existsSync(file)) return [];
  const terms = [];
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^_Avoid_:\s*(.+)$/);
    if (!match) continue;
    for (const part of match[1].split(/[、,，]/)) {
      const term = part.trim();
      if (term) terms.push(term);
    }
  }
  return [...new Set(terms)];
}

// 1. 运行配置的测试与类型检查命令
console.log("1/3 运行测试与类型检查...");
for (const [label, cmd, args] of CONFIG.commands) {
  const res = spawnSync(cmd, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32" && cmd !== process.execPath,
  });
  if (res.status !== 0) fail(label, `${cmd} ${args.join(" ")} 退出码 ${res.status}`);
}

// 2. 扫描 GLOSSARY 禁用词与文档本地死链
console.log("2/3 扫描 GLOSSARY 禁用词与文档本地链接...");
{
  const avoidTerms = parseAvoidTerms();
  const codeFiles = CONFIG.codeDirs.flatMap((d) => walk(path.join(root, d), CONFIG.codeExts));
  const docFiles = CONFIG.docDirs.flatMap((d) => walk(path.join(root, d), [".md", ".html"]));

  if (avoidTerms.length > 0) {
    for (const file of [...codeFiles, ...docFiles]) {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        for (const term of avoidTerms) {
          if (line.includes(term)) {
            fail("glossary", `${rel(file)}:${idx + 1} 出现禁用词「${term}」`);
          }
        }
      });
    }
  }

  const linkFiles = [
    path.join(root, "AGENTS.md"),
    path.join(root, "CODING_STANDARDS.md"),
    ...docFiles,
  ].filter((f) => fs.existsSync(f));

  function checkLink(sourceFile, lineNum, rawTarget) {
    const trimmed = rawTarget.trim().replace(/^<|>$/g, "");
    if (
      !trimmed ||
      trimmed.startsWith("#") ||
      /^(?:https?:|mailto:|data:|javascript:|file:)/i.test(trimmed) ||
      trimmed.includes("${") ||
      trimmed.includes("<")
    ) {
      return;
    }
    const clean = trimmed.split(/[?#]/)[0];
    if (!clean) return;
    const resolved = path.resolve(path.dirname(sourceFile), clean);
    if (!fs.existsSync(resolved)) {
      fail("docs-links", `${rel(sourceFile)}:${lineNum} 本地链接不存在: ${rawTarget}`);
    }
  }

  for (const file of linkFiles) {
    const isHtml = file.endsWith(".html");
    const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
    let inFence = false;
    lines.forEach((line, idx) => {
      if (!isHtml && /^\s*```/.test(line)) {
        inFence = !inFence;
        return;
      }
      if (inFence) return;
      if (isHtml) {
        for (const m of line.matchAll(/\b(?:href|src)=["']([^"']+)["']/g)) {
          checkLink(file, idx + 1, m[1]);
        }
      } else {
        const noCode = line.replace(/`[^`]*`/g, "");
        for (const m of noCode.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
          checkLink(file, idx + 1, m[1]);
        }
      }
    });
  }
}

// 3. 架构与跨端隔离边界扫描
console.log("3/3 检查架构与跨端边界...");
for (const rule of CONFIG.boundaryRules) {
  for (const dir of rule.dirs) {
    for (const file of walk(path.join(root, dir), CONFIG.codeExts)) {
      const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
      lines.forEach((line, idx) => {
        const stripped = line.replace(/\/\/.*$/, "");
        if (rule.forbid.test(stripped)) {
          fail(rule.name, `${rel(file)}:${idx + 1} ${rule.reason}: ${line.trim()}`);
        }
      });
    }
  }
}

if (failures.length) {
  console.error("\n校验未通过：");
  for (const item of failures) console.error(" -", item);
  process.exit(1);
}

console.log("\n全部校验通过。");
