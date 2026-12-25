import { crc32, inflateSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";

const rawArgs = process.argv.slice(2);
const noBrowser = rawArgs.includes("--no-browser");
const args = rawArgs.filter((a) => a !== "--no-browser");
const [mode, target, manifest, ...scope] = args;
const report = { mode, node: process.version };

// 校验 8 位非交错 RGB/RGBA PNG 完整性（兼容 Orca 截图、adb screencap、xcrun simctl screenshot）。
export function validPng(png) {
  if (!png.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) return false;
  const data = [];
  let width, height, channels;
  for (let start = 8; start + 12 <= png.length; ) {
    const length = png.readUInt32BE(start);
    const type = png.toString("latin1", start + 4, start + 8);
    const end = start + 8 + length;
    if (end + 4 > png.length || crc32(png.subarray(start + 4, end)) !== png.readUInt32BE(end)) {
      return false;
    }
    const chunk = png.subarray(start + 8, end);
    if (start === 8) {
      if (type !== "IHDR" || length !== 13) return false;
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      channels = chunk[9] === 2 ? 3 : 4;
      if (
        !width ||
        !height ||
        chunk[8] !== 8 ||
        ![2, 6].includes(chunk[9]) ||
        chunk[10] ||
        chunk[11] ||
        chunk[12]
      ) {
        return false;
      }
    } else if (type === "IDAT") {
      data.push(chunk);
    } else if (type === "IEND") {
      if (length || end + 4 !== png.length || !data.length) return false;
      const stride = 1 + width * channels;
      const size = stride * height;
      if (size > 128 * 1024 * 1024) return false;
      const compressed = Buffer.concat(data);
      const { buffer, engine } = inflateSync(compressed, { maxOutputLength: size, info: true });
      if (buffer.length !== size || engine.bytesWritten !== compressed.length) return false;
      for (let row = 0; row < size; row += stride) {
        if (buffer[row] > 4) return false;
      }
      return true;
    } else if (!/^[a-z][a-zA-Z]{3}$/.test(type) || data.length) {
      return false;
    }
    start = end + 4;
  }
  return false;
}

function reject(reason, status = "failed") {
  throw Object.assign(new Error(reason), { gateStatus: status });
}

function run(command, ...cmdArgs) {
  return execFileSync(command, cmdArgs, {
    encoding: "utf8",
    timeout: 30000,
    stdio: "pipe",
  }).trim();
}

function preflight() {
  if (noBrowser) {
    report.browserCheck = "skipped (--no-browser)";
    return;
  }
  const orca =
    process.env.ORCA_CLI_COMMAND ||
    (process.env.ORCA_DEV_REPO_ROOT
      ? "orca-dev"
      : process.platform === "linux" && !process.env.ORCA_TERMINAL_HANDLE
        ? "orca-ide"
        : "orca");
  const { tabs } = JSON.parse(run(orca, "tab", "list", "--worktree", "current", "--json")).result;
  const page = tabs.find((tab) => (target ? tab.browserPageId === target : tab.active));
  if (!page?.browserPageId) reject("请在当前工作树打开 Orca 验收标签页（或传 --no-browser）", "blocked");
  report.page = page.browserPageId;
  const shot = JSON.parse(run(orca, "screenshot", "--page", report.page, "--json"));
  report.screenshot = shot.result.path;
  if (!validPng(readFileSync(report.screenshot))) reject("截图无效", "blocked");
}

function delivery() {
  if (!/^\d+$/.test(target) || !manifest || !scope.length || scope.some((item) => !item.trim())) {
    reject("需要 PR 编号、清单路径和验收项");
  }
  report.pr = target;
  const pr = JSON.parse(
    run("gh", "pr", "view", target, "--json", "state,headRefName,headRefOid,statusCheckRollup")
  );
  report.remote = run("git", "ls-remote", "origin", "refs/heads/" + report.branch).split(/\s/)[0];
  report.prSha = pr.headRefOid;
  if (
    pr.state !== "OPEN" ||
    pr.headRefName !== report.branch ||
    report.remote !== report.sha ||
    report.prSha !== report.sha
  ) {
    reject("PR 状态、分支或 SHA 不一致");
  }
  report.scope = scope;
  try {
    const proof = JSON.parse(readFileSync(manifest, "utf8"));
    if (proof.sha !== report.sha) reject("证据 SHA 不一致");
    for (const item of scope) {
      const filePath = proof.evidence?.[item];
      if (typeof filePath !== "string" || !statSync(filePath).isFile()) {
        reject("缺少有效证据 " + item);
      }
      const raw = readFileSync(filePath);
      if (filePath.toLowerCase().endsWith(".png")) {
        if (!validPng(raw)) reject("PNG 截图证据损坏或无效 " + item);
      } else if (!raw.toString("utf8").trim()) {
        reject("证据文件为空 " + item);
      }
    }
  } catch (error) {
    if (error.gateStatus) throw error;
    reject("证据核验失败 " + error.message);
  }
  const checks = pr.statusCheckRollup || [];
  report.checks = checks.map((c) => [c.name ?? c.context, c.conclusion || c.status || c.state]);
  if (
    checks.some((c) =>
      c.state
        ? ["ERROR", "FAILURE"].includes(c.state)
        : c.status === "COMPLETED" && !["SUCCESS", "SKIPPED", "NEUTRAL"].includes(c.conclusion)
    )
  ) {
    reject("PR 检查失败");
  }
  const success = checks.filter(
    (c) => c.workflowName === "Check" && c.status === "COMPLETED" && c.conclusion === "SUCCESS"
  );
  const runUrl = (c) => c.detailsUrl?.split("/job/")[0];
  const complete = success.some(
    (policy) =>
      policy.name === "pr-policy" &&
      runUrl(policy) &&
      success.some((c) => c.name === "check" && runUrl(c) === runUrl(policy))
  );
  if (!complete || checks.some((c) => (c.state ? c.state !== "SUCCESS" : c.status !== "COMPLETED"))) {
    reject("PR 检查未完成，需同次运行的 check 和 pr-policy 均成功", "blocked");
  }
}

try {
  if (Number(process.versions.node.split(".")[0]) < 22) reject("需要 Node 22+", "blocked");
  const [dir, common, sha] = run(
    "git",
    "rev-parse",
    "--absolute-git-dir",
    "--path-format=absolute",
    "--git-common-dir",
    "HEAD"
  )
    .split(/\r?\n/);
  report.branch = run("git", "branch", "--show-current");
  report.sha = sha;
  if (dir === common || !report.branch || report.branch === "main") {
    reject("需要独立工作树和任务分支");
  }
  if (mode === "preflight") preflight();
  else if (mode === "delivery") delivery();
  else reject("需要 preflight 或 delivery");
  report.status = "passed";
} catch (error) {
  report.status = error.gateStatus ?? "blocked";
  report.reason = error.message;
  process.exitCode = report.status === "failed" ? 1 : 2;
}
console.log(JSON.stringify(report));
