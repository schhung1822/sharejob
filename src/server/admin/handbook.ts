"use server";

import { existsSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { findIdNumberPath } from "@/lib/sensitive-id";
import { foldVi, slugify } from "@/lib/utils";
import {
  HANDBOOK_STATUSES,
  handbookArticleInputSchema,
  handbookCategoryInputSchema,
  hasSections,
  publishBlockers,
  renumber,
  reorderIds,
  uniqueSlug,
  type HandbookArticleInput,
} from "@/lib/handbook-admin";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { hasMissingImage } from "@/server/handbook/images";
import { handbookOrder } from "@/server/handbook/order";

/**
 * Server action Admin › Cẩm nang (quyền `content.manage`, dùng chung với Thông báo & hướng dẫn).
 * Mọi hàm: kiểm tra quyền trước, kiểm tra dữ liệu bằng Zod, ghi nhật ký kiểm toán, làm mới trang công khai.
 */

const idSchema = z.string().min(1).max(40);
const optionalId = idSchema.optional();

const ID_NUMBER_IN_ARTICLE =
  "Nội dung có dãy số giống số giấy tờ tuỳ thân (CCCD/CMND, hộ chiếu). Bạn xoá số này trước khi lưu.";

/** Địa chỉ ảnh có mã ngẫu nhiên, không phải chữ người soạn nhập. */
const IMAGE_URL = /\/api\/cam-nang\/anh\/[a-z0-9]+(?:\?s=\d+x\d+)?/g;

/** Làm mới Admin, danh sách cẩm nang, các bài liên quan tới `slugs` và trang chủ (có khối cẩm nang). */
function refresh(...slugs: Array<string | null | undefined>) {
  revalidatePath("/admin/cam-nang");
  revalidatePath("/cam-nang");
  for (const slug of new Set(slugs)) if (slug) revalidatePath(`/cam-nang/${slug}`);
  revalidatePath("/");
  revalidatePath("/gioi-thieu");
}

function refreshAllArticles() {
  refresh();
  revalidatePath("/cam-nang/[slug]", "page");
}

/** Lỗi trùng khoá duy nhất (slug) của Prisma - hai người lưu cùng lúc. */
function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
}

/** Ảnh bìa phải có thật trong public/. Chỉ kiểm tra khi thư mục public/handbook có trên máy chủ (ảnh có thể do CDN phục vụ). */
function assertCoverImageExists(path: string) {
  const root = join(process.cwd(), "public");
  if (!existsSync(join(root, "handbook"))) return;
  if (!existsSync(join(root, ...path.split("/").filter(Boolean)))) {
    throw new ActionError("Không thấy ảnh này trong thư mục public/handbook.", {
      coverImage: "Chưa có file này trong public/handbook",
    });
  }
}

/* ---------- Bài viết ---------- */

export async function saveHandbookArticle(input: HandbookArticleInput & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const data = handbookArticleInputSchema.parse(input);
    const id = optionalId.parse(input.id || undefined);

    // Không thu số giấy tờ tuỳ thân ở bất kỳ ô văn bản tự do nào (CLAUDE.md mục 7)
    const hit = findIdNumberPath({
      title: data.title,
      excerpt: data.excerpt,
      body: data.body.replace(IMAGE_URL, ""),
      tags: data.tags,
    });
    if (hit !== null) {
      const field = hit.split(".")[0]!;
      throw new ActionError(ID_NUMBER_IN_ARTICLE, { [field]: ID_NUMBER_IN_ARTICLE });
    }

    const [category, slugOwner, existing] = await Promise.all([
      db.handbookCategory.findUnique({ where: { id: data.categoryId }, select: { id: true } }),
      db.handbookArticle.findUnique({ where: { slug: data.slug }, select: { id: true } }),
      id ? db.handbookArticle.findUnique({ where: { id } }) : Promise.resolve(null),
    ]);
    if (!category)
      throw new ActionError("Chủ đề này không còn nữa. Bạn chọn lại chủ đề.", { categoryId: "Chọn lại chủ đề" });
    if (id && !existing) throw new ActionError("Bài viết không còn tồn tại. Có thể đã bị xoá ở nơi khác.");
    if (slugOwner && slugOwner.id !== id)
      throw new ActionError("Đã có bài khác dùng đường dẫn này.", { slug: "Đã có bài khác dùng đường dẫn này" });
    if (data.coverImage?.startsWith("/handbook/")) assertCoverImageExists(data.coverImage);
    else if (data.coverImage && (await hasMissingImage(data.coverImage)))
      throw new ActionError("Ảnh bìa không còn trong kho ảnh.", { coverImage: "Chọn hoặc tải lại ảnh bìa" });
    if (await hasMissingImage(data.body))
      throw new ActionError("Trong bài có ảnh không còn trong kho. Bạn xoá ảnh đó hoặc tải lại.", {
        body: "Có ảnh trong bài không còn trong kho",
      });

    let sortOrder = data.sortOrder ?? existing?.sortOrder;
    if (sortOrder === undefined) {
      // Bài mới mặc định xuống cuối danh sách, không tự chiếm vị trí bài nổi bật
      const max = await db.handbookArticle.aggregate({ _max: { sortOrder: true } });
      sortOrder = (max._max.sortOrder ?? -1) + 1;
    }
    // Ngày đăng đặt một lần khi bài được đăng lần đầu; gỡ về nháp rồi đăng lại không đổi ngày
    const publishedAt = existing?.publishedAt ?? (data.status === "PUBLISHED" ? new Date() : null);

    const fields = {
      slug: data.slug,
      title: data.title,
      excerpt: data.excerpt,
      categoryId: data.categoryId,
      tags: data.tags,
      body: data.body,
      coverIcon: data.coverIcon,
      coverTone: data.coverTone,
      coverImage: data.coverImage,
      aiAssisted: data.aiAssisted,
      status: data.status,
      sortOrder,
      publishedAt,
    };
    let row;
    try {
      row = id
        ? await db.handbookArticle.update({ where: { id }, data: fields })
        : await db.handbookArticle.create({ data: { ...fields, createdBy: admin.id } });
    } catch (e) {
      if (isUniqueViolation(e))
        throw new ActionError("Đã có bài khác dùng đường dẫn này.", { slug: "Đã có bài khác dùng đường dẫn này" });
      throw e;
    }

    const slugChanged = existing !== null && existing.slug !== row.slug;
    await audit({
      actorId: admin.id,
      action: id ? "handbook.update" : "handbook.create",
      targetType: "handbook",
      targetId: row.id,
      meta: { slug: row.slug, status: row.status, ...(slugChanged ? { slugFrom: existing.slug } : {}) },
    });
    refresh(row.slug, existing?.slug);

    // Không chặn lưu, chỉ nhắc
    const warnings: string[] = [];
    if (row.status === "PUBLISHED" && !hasSections(row.body))
      warnings.push("Bài chưa có Mục lớn nào nên trang bài viết sẽ không có mục lục.");
    if (slugChanged && existing.status === "PUBLISHED")
      warnings.push(`Đường dẫn cũ /cam-nang/${existing.slug} không còn mở được. Bạn cập nhật các link đã chia sẻ.`);
    return { id: row.id, slug: row.slug, warnings };
  }, "Đã lưu bài viết.");
}

export async function setHandbookStatus(input: { id: string; status: "DRAFT" | "PUBLISHED" }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id, status } = z.object({ id: idSchema, status: z.enum(HANDBOOK_STATUSES) }).parse(input);
    const existing = await db.handbookArticle.findUnique({ where: { id } });
    if (!existing) throw new ActionError("Bài viết không còn tồn tại.");
    if (existing.status === status) return { id, status };
    if (status === "PUBLISHED") {
      const blockers = publishBlockers(existing);
      if (blockers.length) throw new ActionError(`Chưa đăng được: ${blockers.join("; ")}. Bạn mở bài để bổ sung.`);
    }
    await db.handbookArticle.update({
      where: { id },
      data: { status, publishedAt: existing.publishedAt ?? (status === "PUBLISHED" ? new Date() : null) },
    });
    await audit({
      actorId: admin.id,
      action: status === "PUBLISHED" ? "handbook.publish" : "handbook.unpublish",
      targetType: "handbook",
      targetId: id,
      meta: { slug: existing.slug },
    });
    refresh(existing.slug);
    return { id, status };
  });
}

export async function deleteHandbookArticle(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id } = z.object({ id: idSchema }).parse(input);
    const existing = await db.handbookArticle.findUnique({ where: { id }, select: { slug: true } });
    if (!existing) throw new ActionError("Bài viết không còn tồn tại.");
    await db.handbookArticle.delete({ where: { id } });
    await audit({
      actorId: admin.id,
      action: "handbook.delete",
      targetType: "handbook",
      targetId: id,
      meta: { slug: existing.slug },
    });
    refresh(existing.slug);
  }, "Đã xoá bài viết.");
}

const moveSchema = z.object({
  id: idSchema,
  targetId: idSchema,
  placement: z.enum(["before", "after"]),
});

/** Đưa bài tới trước/sau một bài khác rồi đánh lại số thứ tự 0..n-1 cho cả danh sách (kể cả bản nháp). */
export async function moveHandbookArticle(input: { id: string; targetId: string; placement: "before" | "after" }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id, targetId, placement } = moveSchema.parse(input);
    const rows = await db.handbookArticle.findMany({
      orderBy: handbookOrder(),
      select: { id: true, sortOrder: true, updatedAt: true },
    });
    const next = reorderIds(
      rows.map((r) => r.id),
      id,
      targetId,
      placement,
    );
    if (!next) throw new ActionError("Không sắp xếp được bài này. Bạn tải lại trang rồi thử lại.");
    const updates = renumber(rows, next);
    if (updates.length) {
      const updatedAt = new Map(rows.map((r) => [r.id, r.updatedAt]));
      // Giữ nguyên `updatedAt`: đổi thứ tự không phải là sửa nội dung bài
      await db.$transaction(
        updates.map((u) =>
          db.handbookArticle.update({
            where: { id: u.id },
            data: { sortOrder: u.sortOrder, updatedAt: updatedAt.get(u.id) },
          }),
        ),
      );
    }
    await audit({
      actorId: admin.id,
      action: "handbook.reorder",
      targetType: "handbook",
      targetId: id,
      meta: { targetId, placement },
    });
    refresh();
  });
}

/* ---------- Chủ đề ---------- */

export async function saveHandbookCategory(input: { id?: string; name: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { name } = handbookCategoryInputSchema.parse(input);
    const id = optionalId.parse(input.id || undefined);
    if (findIdNumberPath(name) !== null) throw new ActionError(ID_NUMBER_IN_ARTICLE, { name: ID_NUMBER_IN_ARTICLE });

    const all = await db.handbookCategory.findMany({ select: { id: true, slug: true, name: true, sortOrder: true } });
    if (all.some((c) => c.id !== id && foldVi(c.name) === foldVi(name)))
      throw new ActionError("Đã có chủ đề cùng tên.", { name: "Đã có chủ đề cùng tên" });

    let row;
    if (id) {
      if (!all.some((c) => c.id === id)) throw new ActionError("Chủ đề không còn tồn tại.");
      // Đổi tên không đổi slug để bộ lọc và liên kết đang dùng không hỏng
      row = await db.handbookCategory.update({ where: { id }, data: { name } });
    } else {
      const base = slugify(name, 60);
      if (!base) throw new ActionError("Tên chủ đề cần có chữ cái hoặc số.", { name: "Cần có chữ cái hoặc số" });
      row = await db.handbookCategory.create({
        data: {
          name,
          slug: uniqueSlug(base, new Set(all.map((c) => c.slug))),
          sortOrder: all.reduce((m, c) => Math.max(m, c.sortOrder), -1) + 1,
        },
      });
    }
    await audit({
      actorId: admin.id,
      action: id ? "handbook.category.update" : "handbook.category.create",
      targetType: "handbook-category",
      targetId: row.id,
      meta: { slug: row.slug },
    });
    refreshAllArticles();
    return { id: row.id };
  }, "Đã lưu chủ đề.");
}

export async function deleteHandbookCategory(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id } = z.object({ id: idSchema }).parse(input);
    const existing = await db.handbookCategory.findUnique({
      where: { id },
      select: { slug: true, _count: { select: { articles: true } } },
    });
    if (!existing) throw new ActionError("Chủ đề không còn tồn tại.");
    if (existing._count.articles > 0)
      throw new ActionError(
        `Chủ đề còn ${existing._count.articles} bài viết. Bạn chuyển các bài sang chủ đề khác trước khi xoá.`,
      );
    try {
      await db.handbookCategory.delete({ where: { id } });
    } catch (e) {
      // Có người vừa thêm bài vào chủ đề này (khoá ngoại Restrict)
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003")
        throw new ActionError("Chủ đề vừa có bài viết mới. Bạn chuyển bài sang chủ đề khác trước khi xoá.");
      throw e;
    }
    await audit({
      actorId: admin.id,
      action: "handbook.category.delete",
      targetType: "handbook-category",
      targetId: id,
      meta: { slug: existing.slug },
    });
    refreshAllArticles();
  }, "Đã xoá chủ đề.");
}

export async function moveHandbookCategory(input: { id: string; targetId: string; placement: "before" | "after" }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id, targetId, placement } = moveSchema.parse(input);
    const rows = await db.handbookCategory.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, sortOrder: true },
    });
    const next = reorderIds(
      rows.map((r) => r.id),
      id,
      targetId,
      placement,
    );
    if (!next) throw new ActionError("Không sắp xếp được chủ đề này. Bạn tải lại trang rồi thử lại.");
    const updates = renumber(rows, next);
    if (updates.length)
      await db.$transaction(
        updates.map((u) => db.handbookCategory.update({ where: { id: u.id }, data: { sortOrder: u.sortOrder } })),
      );
    await audit({
      actorId: admin.id,
      action: "handbook.category.reorder",
      targetType: "handbook-category",
      targetId: id,
      meta: { targetId, placement },
    });
    refreshAllArticles();
  });
}
