/**
 * Seed dữ liệu ban đầu: `pnpm db:seed` (chạy lại an toàn - chỉ thêm phần còn thiếu).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { PrismaClient, type LegalType } from "@prisma/client";
import { seedCatalog } from "./catalog";
import { seedHelp } from "./help";
import { seedMessageTemplates } from "./messages";
import { seedCvTemplates } from "./templates";
import { DEFAULT_PROMPTS } from "../../src/server/ai/prompts/defaults";

const db = new PrismaClient();

const LEGAL_FILES: Array<{ type: LegalType; file: string; title: string; material: boolean }> = [
  { type: "TERMS", file: "terms-of-service.md", title: "Điều khoản dịch vụ", material: true },
  { type: "PRIVACY", file: "privacy-policy.md", title: "Chính sách bảo mật", material: true },
  { type: "COOKIE", file: "cookie-policy.md", title: "Chính sách cookie", material: false },
  { type: "AI_NOTICE", file: "ai-notice.md", title: "Thông báo sử dụng AI", material: false },
  { type: "MARKETING", file: "marketing-policy.md", title: "Chính sách gửi tin & huỷ đăng ký", material: false },
];

async function seedLegal() {
  for (const l of LEGAL_FILES) {
    const exists = await db.legalDocument.findFirst({ where: { type: l.type } });
    if (exists) continue;
    const raw = readFileSync(join(process.cwd(), "docs/legal", l.file), "utf8");
    const content = raw.replace(/^---[\s\S]*?---\s*/, "");
    await db.legalDocument.create({
      data: {
        type: l.type,
        version: "1.0.0",
        title: l.title,
        content,
        contentHash: createHash("sha256").update(content).digest("hex"),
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

async function seedPrompts() {
  for (const [key, p] of Object.entries(DEFAULT_PROMPTS)) {
    const exists = await db.prompt.findFirst({ where: { key } });
    if (exists) continue;
    await db.prompt.create({
      data: { key, version: 1, system: p.system, content: p.content, isActive: true, note: p.note, createdBy: "seed" },
    });
  }
}

async function main() {
  await seedCatalog(db);
  await seedLegal();
  await seedPrompts();
  await seedHelp(db);
  await seedMessageTemplates(db);
  await seedCvTemplates(db);
  console.log("Seed xong.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
