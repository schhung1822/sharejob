#!/usr/bin/env node
// PreToolUse guard for Write/Edit/MultiEdit.
// Blocks (exit 2) changes that break the project's hard rules (see CLAUDE.md §0, §8, §10):
//  1. PII must never reach the AI layer: src/server/ai/** may not import profile/crypto modules
//     or touch candidate/profile fields.
//  2. lucide icons are forbidden (Hugeicons only).
//  3. Real env files must not be written (only .env.example).
//  4. Em dash is not allowed in user-facing Vietnamese copy (use "-").
import { readFileSync } from "node:fs";

let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const ti = input.tool_input ?? {};
const filePath = String(ti.file_path ?? "").replaceAll("\\", "/");
const chunks = [];
if (typeof ti.content === "string") chunks.push(ti.content);
if (typeof ti.new_string === "string") chunks.push(ti.new_string);
if (Array.isArray(ti.edits)) {
  for (const e of ti.edits) if (typeof e?.new_string === "string") chunks.push(e.new_string);
}
const text = chunks.join("\n");

const errors = [];

// 3. env files
if (/(^|\/)\.env(\.[^/]*)?$/.test(filePath) && !filePath.endsWith(".env.example")) {
  errors.push("Không được ghi file env thật. Chỉ sửa .env.example; secret do người dùng tự điền.");
}

const isSource = /\.(tsx?|jsx?|mjs|cjs)$/.test(filePath);

// 1. PII boundary
if (isSource && /(^|\/)src\/server\/ai\//.test(filePath)) {
  const forbidden = [
    [/from\s+["'][^"']*server\/profile[^"']*["']/, "import từ src/server/profile"],
    [/from\s+["'][^"']*lib\/crypto[^"']*["']/, "import hàm mã hoá/giải mã (lib/crypto)"],
    [/\bdecrypt\w*\s*\(/, "gọi hàm decrypt"],
    [/prisma\.(candidate\w*|profile|user|experience|education)\b/i, "truy vấn bảng hồ sơ/ứng viên"],
    [
      /\b(profile|candidate|applicant|user)\??\.(fullName|name|email|workEmail|phone|address|dob|birthDate|school|educations?|experiences?|avatar)\b/,
      "đọc trường PII của ứng viên",
    ],
  ];
  for (const [re, label] of forbidden) {
    if (re.test(text)) {
      errors.push(
        `Vi phạm ranh giới PII trong src/server/ai/**: ${label}. AI chỉ được nhận AiSafeInput (JD đã redact + tên biến). Xem docs/ai-pipeline.md.`,
      );
    }
  }
}

// 2. lucide
if (isSource && /from\s+["']lucide(-react)?["']/.test(text)) {
  errors.push("Cấm dùng lucide. Dùng Hugeicons (@hugeicons/react + @hugeicons/core-free-icons, strokeWidth={2}).");
}

// 4. em dash in UI source / legal docs
if ((/\.(tsx|jsx)$/.test(filePath) || /docs\/legal\//.test(filePath)) && text.includes("\u2014")) {
  errors.push('Văn phong: dùng dấu "-" thay cho gạch dài (U+2014).');
}

if (errors.length) {
  process.stderr.write("[guard] Thay đổi bị chặn:\n- " + errors.join("\n- ") + "\n");
  process.exit(2);
}
process.exit(0);
