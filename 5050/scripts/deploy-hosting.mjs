import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const envPath = resolve(root, ".env.local");
const example = resolve(root, "cloudbaserc.example.json");
const target = resolve(root, "cloudbaserc.json");

function readEnvId() {
  if (process.env.VITE_CLOUDBASE_ENV) return process.env.VITE_CLOUDBASE_ENV.trim();
  if (!existsSync(envPath)) return "";
  const text = readFileSync(envPath, "utf8");
  const match = text.match(/^VITE_CLOUDBASE_ENV=(.*)$/m);
  return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
}

const envId = readEnvId();
if (!envId) {
  console.error("缺少 VITE_CLOUDBASE_ENV。先在腾讯云开发创建环境，写入 5050/.env.local，再复制 cloudbaserc.example.json 为 cloudbaserc.json。");
  process.exit(1);
}

if (!existsSync(target)) {
  const raw = JSON.parse(readFileSync(example, "utf8"));
  raw.envId = envId;
  writeFileSync(target, JSON.stringify(raw, null, 2));
  console.log("已生成 cloudbaserc.json");
}

function run(cmd, args) {
  const res = spawnSync(cmd, args, { cwd: root, stdio: "inherit", shell: true });
  if (res.status) process.exit(res.status || 1);
}

console.log("部署静态托管到云开发环境:", envId);
run("npx", ["--yes", "@cloudbase/cli@latest", "framework", "deploy", "-e", envId]);
