import type { PrismaClient } from "@prisma/client";
import { DEFAULT_TEMPLATES } from "../../src/server/cv/templates";

/** Mẫu CV mặc định - upsert theo slug (không ghi đè mẫu admin đã sửa). */
export async function seedCvTemplates(db: PrismaClient) {
  for (const t of DEFAULT_TEMPLATES) {
    await db.cvTemplate.upsert({
      where: { slug: t.slug },
      create: {
        slug: t.slug,
        name: t.name,
        description: t.description,
        order: t.order,
        previewAccent: t.previewAccent,
        manifest: t.manifest,
        designTokens: t.designTokens,
        html: t.html,
        css: t.css,
        isActive: true,
      },
      update: {},
    });
  }
}
