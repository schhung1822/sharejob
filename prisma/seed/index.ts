/**
 * Seed dữ liệu ban đầu: `pnpm db:seed` (chạy lại an toàn - chỉ thêm phần còn thiếu).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { PrismaClient, type LegalType } from "@prisma/client";
import { seedCatalog } from "./catalog";
import { seedProvinces } from "./provinces";
import { seedHelp } from "./help";
import { seedMessageTemplates } from "./messages";
import { seedCvTemplates } from "./templates";
import { seedKnowledge } from "./knowledge";
import { seedHandbook } from "./handbook";
import { seedSurveys } from "./surveys";
import { DEFAULT_PROMPTS } from "../../src/server/ai/prompts/defaults";

const db = new PrismaClient();

const LEGAL_FILES: Array<{ type: LegalType; file: string; title: string; material: boolean }> = [
  { type: "TERMS", file: "terms-of-service.md", title: "Điều khoản dịch vụ", material: true },
  { type: "PRIVACY", file: "privacy-policy.md", title: "Chính sách bảo mật", material: true },
  { type: "COOKIE", file: "cookie-policy.md", title: "Chính sách cookie", material: false },
  { type: "AI_NOTICE", file: "ai-notice.md", title: "Thông báo sử dụng AI", material: false },
  { type: "MARKETING", file: "marketing-policy.md", title: "Chính sách gửi tin & huỷ đăng ký", material: false },
];

function bumpMinor(v: string) {
  const [maj = 1, min = 0] = v.split(".").map((x) => Number.parseInt(x, 10) || 0);
  return `${maj}.${min + 1}.0`;
}

async function seedLegal() {
  for (const l of LEGAL_FILES) {
    const raw = readFileSync(join(process.cwd(), "docs/legal", l.file), "utf8");
    const content = raw.replace(/^---[\s\S]*?---\s*/, "");
    // Frontmatter: version (phiên bản mong muốn), summary (tóm tắt thay đổi - hiện trong thông báo gửi người dùng)
    const front = raw.match(/^---([\s\S]*?)---/)?.[1] ?? "";
    const fmVersion = front.match(/^version:\s*(\S+)\s*$/m)?.[1];
    const fmSummary = front.match(/^summary:\s*(.+?)\s*$/m)?.[1];
    const contentHash = createHash("sha256").update(content).digest("hex");
    const exists = await db.legalDocument.findFirst({ where: { type: l.type } });
    if (exists) {
      // Bản mặc định đổi nội dung → tạo BẢN NHÁP mới (không tự công bố) để admin rà soát và công bố.
      // Bỏ qua nếu đã có bản cùng nội dung, hoặc bản mới nhất do admin tự soạn.
      if (await db.legalDocument.findFirst({ where: { type: l.type, contentHash } })) continue;
      const latest = await db.legalDocument.findFirst({ where: { type: l.type }, orderBy: { createdAt: "desc" } });
      if (!latest || latest.createdBy !== "seed") {
        console.warn(
          `Chính sách ${l.type}: có bản mặc định mới (${fmVersion ?? "?"}) nhưng bản mới nhất do admin soạn - không tự tạo bản nháp. Hãy cập nhật thủ công từ docs/legal/${l.file}.`,
        );
        continue;
      }
      let version =
        fmVersion && !(await db.legalDocument.findFirst({ where: { type: l.type, version: fmVersion } }))
          ? fmVersion
          : bumpMinor(latest.version);
      while (await db.legalDocument.findFirst({ where: { type: l.type, version } })) version = bumpMinor(version);
      await db.legalDocument.create({
        data: {
          type: l.type,
          version,
          title: l.title,
          content,
          contentHash,
          summary: fmSummary ?? "Bản cập nhật mặc định của hệ thống - rà soát rồi bấm Công bố",
          material: l.material,
          status: "DRAFT",
          createdBy: "seed",
        },
      });
      continue;
    }
    await db.legalDocument.create({
      data: {
        type: l.type,
        version: "1.0.0",
        title: l.title,
        content,
        contentHash,
        summary: "Phiên bản đầu tiên",
        material: l.material,
        status: "PUBLISHED",
        effectiveAt: new Date(),
        publishedAt: new Date(),
        createdBy: "seed",
      },
    });
  }
}

/**
 * Prompt mặc định: thêm phiên bản mới khi nội dung mặc định thay đổi.
 * Chỉ tự kích hoạt nếu prompt đang chạy là bản do seed tạo (admin chưa tự sửa).
 */
async function seedPrompts() {
  for (const [key, p] of Object.entries(DEFAULT_PROMPTS)) {
    const same = await db.prompt.findFirst({ where: { key, system: p.system, content: p.content } });
    if (same) continue;
    const latest = await db.prompt.findFirst({ where: { key }, orderBy: { version: "desc" } });
    const active = await db.prompt.findFirst({ where: { key, isActive: true } });
    const activate = !active || active.createdBy === "seed";
    const version = (latest?.version ?? 0) + 1;
    await db.$transaction([
      ...(activate ? [db.prompt.updateMany({ where: { key }, data: { isActive: false } })] : []),
      db.prompt.create({
        data: {
          key,
          version,
          system: p.system,
          content: p.content,
          isActive: activate,
          note: p.note,
          createdBy: "seed",
        },
      }),
    ]);
    console.log(
      `Prompt ${key}: thêm v${version}${activate ? " (đang chạy)" : " (chưa kích hoạt - admin đã tuỳ chỉnh)"}`,
    );
  }
}

async function main() {
  await seedCatalog(db);
  await seedProvinces(db);
  await seedLegal();
  await seedPrompts();
  await seedHelp(db);
  await seedMessageTemplates(db);
  await seedCvTemplates(db);
  await seedKnowledge(db);
  await seedHandbook(db);
  await seedSurveys(db);
  console.log("Seed xong.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
