import { execFileSync } from "node:child_process";
import fs from "node:fs";

const WATCH_PREFIXES = [
  "packages/shared/",
  "packages/core/",
  "src/core/",
  "docs/adr/",
  ".github/",
  "scripts/",
  ".githooks/",
];

const WATCH_FILES = new Set([
  "GLOSSARY.md",
  "AGENTS.md",
  "orca.yaml",
  "package.json",
  "skills-lock.json",
]);

function isWatchPath(filePath) {
  const normalized = filePath.trim().replace(/\\/g, "/");
  if (!normalized) return false;
  if (WATCH_FILES.has(normalized)) return true;
  return WATCH_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

function getArg(flag) {
  const idx = process.argv.indexOf(flag);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1] : null;
}

const bodyFile = getArg("--body-file");
const body = bodyFile ? fs.readFileSync(bodyFile, "utf8") : process.env.PR_BODY || "";

let changedFiles = [];
if (process.env.CHANGED_FILES !== undefined) {
  changedFiles = process.env.CHANGED_FILES.split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
} else {
  const baseRef = getArg("--base") || process.env.PR_BASE_REF || "origin/main";
  const out = execFileSync("git", ["diff", "--name-only", `${baseRef}...HEAD`], {
    encoding: "utf8",
  });
  changedFiles = out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const errors = [];
const cleanBody = body.replace(/<!--[\s\S]*?-->/g, "");

for (const heading of ["## Summary", "## Evidence", "## Merge Danger"]) {
  if (!new RegExp(`^${heading}\\s*$`, "m").test(cleanBody)) {
    errors.push(`PR 正文缺少章节「${heading}」（请遵循 .github/pull_request_template.md）`);
  }
}

const modeMatch = cleanBody.match(/\*\*Mode:\*\*\s*(Ship|Show|Ask)\b/i);
const mode = modeMatch ? modeMatch[1].toLowerCase() : null;
if (!mode) {
  errors.push("PR 正文缺少有效的 **Mode:** 标记（必须为 Ship、Show 或 Ask）");
}

const hitWatchFiles = changedFiles.filter(isWatchPath);

if (errors.length > 0) {
  console.error("❌ PR 规范检查未通过：");
  for (const err of errors) console.error(" -", err);
  process.exit(1);
}

console.log(
  `✅ PR 规范检查通过（Mode: ${modeMatch[1]}，改动文件 ${changedFiles.length} 个，核心关注路径命中 ${hitWatchFiles.length} 个）`
);
if (hitWatchFiles.length > 0 && mode !== "ask") {
  console.log(
    `ℹ️ 提示：本次触碰共享核心路径（不阻塞 ${modeMatch[1]} 合并，拿不准时可顺手 @ 队友看一眼）：\n  - ${hitWatchFiles.join("\n  - ")}`
  );
}
