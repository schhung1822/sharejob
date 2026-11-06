import type { PrismaClient } from "@prisma/client";
import { DEFAULT_TEMPLATES } from "../../src/server/cv/templates";

const CLASSIFY_KEYS = ["category", "level", "region", "language", "tags", "standardNote", "recommendedFor"] as const;

/**
 * Mẫu CV hệ thống - upsert theo slug.
 * - Mẫu chưa bị admin sửa (updatedAt ≈ createdAt hoặc lần cập nhật cuối do seed): cập nhật toàn bộ nội dung.
 * - Mẫu admin đã sửa: chỉ bổ sung thông tin phân loại (category, region...) vào manifest, giữ nguyên HTML/CSS.
 */
export async function seedCvTemplates(db: PrismaClient) {
  for (const t of DEFAULT_TEMPLATES) {
    const existing = await db.cvTemplate.findUnique({ where: { slug: t.slug } });
    const full = {
      name: t.name,
      description: t.description,
      order: t.order,
      previewAccent: t.previewAccent,
      manifest: t.manifest as object,
      designTokens: t.designTokens as object,
      html: t.html,
      css: t.css,
    };
    if (!existing) {
      await db.cvTemplate.create({ data: { slug: t.slug, ...full, isActive: true } });
      continue;
    }
    const prevManifest = (existing.manifest ?? {}) as Record<string, unknown>;
    const seedOwned =
      existing.updatedAt.getTime() - existing.createdAt.getTime() < 5_000 ||
      typeof prevManifest.seedVersion === "number";
    if (seedOwned) {
      await db.cvTemplate.update({
        where: { id: existing.id },
        data: { ...full, manifest: { ...(t.manifest as object), seedVersion: SEED_VERSION } },
      });
    } else {
      const merged: Record<string, unknown> = { ...prevManifest };
      const src = t.manifest as Record<string, unknown>;
      for (const k of CLASSIFY_KEYS) if (merged[k] === undefined && src[k] !== undefined) merged[k] = src[k];
      await db.cvTemplate.update({ where: { id: existing.id }, data: { manifest: merged as object } });
    }
  }
}

/** Đánh dấu mẫu do seed ghi lần gần nhất - admin lưu lại sẽ ghi đè manifest không còn khoá này. */
const SEED_VERSION = 2;
