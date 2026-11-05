#!/usr/bin/env node
// PostToolUse: format the edited file with Prettier if the project has it installed. Never blocks.
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

try {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const file = input.tool_input?.file_path;
  const root = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  const bin = join(root, "node_modules", ".bin", "prettier");
  if (file && existsSync(bin) && /\.(tsx?|jsx?|mjs|cjs|json|css|md|prisma)$/.test(file)) {
    spawnSync(bin, ["--write", "--log-level", "silent", file], { cwd: root, stdio: "ignore", timeout: 25000 });
  }
} catch {
  // ignore
}
process.exit(0);
