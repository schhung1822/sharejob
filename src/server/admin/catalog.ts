"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { normalizeVi } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { slugify } from "@/lib/utils";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { invalidateKnowledgeCache } from "@/server/knowledge/query";

const keywordList = z
  .union([z.array(z.string()), z.string()])
  .transform((v) => (Array.isArray(v) ? v : v.split(/[,\n]/)))
  .transform((arr) => Array.from(new Set(arr.map((s) => s.trim()).filter(Boolean))).slice(0, 40));

function done(path = "/admin/danh-muc") {
  revalidatePath(path);
}

/* ---------- Lĩnh vực ---------- */

const fieldSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên lĩnh vực").max(80),
  slug: z.string().trim().max(60).optional(),
  description: z.string().trim().max(300).optional().nullable(),
  keywords: keywordList.default([]),
});

export async function upsertField(input: z.input<typeof fieldSchema> & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const d = fieldSchema.parse(input);
    const slug = slugify(d.slug || d.name, 60);
    if (!slug) throw new ActionError("Tên lĩnh vực chưa hợp lệ.", { name: "Tên chưa hợp lệ" });
    const dupe = await db.fieldCategory.findFirst({
      where: {
        OR: [{ slug }, { name: { equals: d.name, mode: "insensitive" } }],
        NOT: input.id ? { id: input.id } : undefined,
      },
    });
    if (dupe) throw new ActionError("Đã có lĩnh vực trùng tên hoặc mã.", { name: "Trùng với lĩnh vực đã có" });
    const data = { name: d.name, slug, description: d.description || null, keywords: d.keywords };
    const row = input.id
      ? await db.fieldCategory.update({ where: { id: input.id }, data })
      : await db.fieldCategory.create({
          data: { ...data, status: "ACTIVE", order: (await db.fieldCategory.count()) + 1 },
        });
    await audit({
      actorId: admin.id,
      action: input.id ? "field.update" : "field.create",
      targetType: "field",
      targetId: row.id,
    });
    done();
    return { id: row.id };
  }, "Đã lưu lĩnh vực.");
}

export async function deleteField(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    const used = await db.candidateField.count({ where: { fieldId: id } });
    await db.fieldCategory.delete({ where: { id } });
    await audit({
      actorId: admin.id,
      action: "field.delete",
      targetType: "field",
      targetId: id,
      meta: { candidatesAffected: used },
    });
    done();
    return { used };
  }, "Đã xoá lĩnh vực.");
}

export async function moveField(input: { id: string; direction: "up" | "down" }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const data = z.object({ id: z.string(), direction: z.enum(["up", "down"]) }).parse(input);
    const all = await db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ order: "asc" }, { name: "asc" }],
    });
    const i = all.findIndex((f) => f.id === data.id);
    const j = data.direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    await db.$transaction(all.map((f, idx) => db.fieldCategory.update({ where: { id: f.id }, data: { order: idx } })));
    await audit({ actorId: admin.id, action: "field.reorder", targetType: "field", targetId: data.id });
    done();
  });
}

/* ---------- Trường học ---------- */

const schoolSchema = z.object({
  name: z.string().trim().min(3, "Nhập tên trường").max(160),
  shortName: z.string().trim().max(20).optional().nullable(),
  city: z.string().trim().max(60).optional().nullable(),
});

export async function upsertSchool(input: z.input<typeof schoolSchema> & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const d = schoolSchema.parse(input);
    const dupe = await db.school.findFirst({
      where: { name: { equals: d.name, mode: "insensitive" }, NOT: input.id ? { id: input.id } : undefined },
    });
    if (dupe) throw new ActionError("Đã có trường cùng tên.", { name: "Trùng tên" });
    const data = { name: d.name, shortName: d.shortName || null, city: d.city || null };
    const row = input.id
      ? await db.school.update({ where: { id: input.id }, data })
      : await db.school.create({ data: { ...data, status: "ACTIVE" } });
    await audit({
      actorId: admin.id,
      action: input.id ? "school.update" : "school.create",
      targetType: "school",
      targetId: row.id,
    });
    done();
  }, "Đã lưu trường học.");
}

/** Nhập nhiều dòng: "Tên trường | Viết tắt | Tỉnh/thành" mỗi dòng. */
export async function importSchools(input: { text: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const { text } = z.object({ text: z.string().max(100_000) }).parse(input);
    const rows = text
      .split(/\r?\n/)
      .map((l) => l.split("|").map((s) => s.trim()))
      .filter((p) => p[0] && p[0].length >= 3)
      .slice(0, 2000);
    if (!rows.length) throw new ActionError("Không có dòng hợp lệ. Mỗi dòng: Tên trường | Viết tắt | Tỉnh/thành");
    const existing = new Set((await db.school.findMany({ select: { name: true } })).map((s) => normalizeVi(s.name)));
    const fresh = rows.filter((r) => !existing.has(normalizeVi(r[0])));
    const seen = new Set<string>();
    const data = fresh
      .filter((r) => (seen.has(normalizeVi(r[0])) ? false : (seen.add(normalizeVi(r[0])), true)))
      .map((r) => ({
        name: r[0].slice(0, 160),
        shortName: r[1]?.slice(0, 20) || null,
        city: r[2]?.slice(0, 60) || null,
        status: "ACTIVE" as const,
      }));
    if (data.length) await db.school.createMany({ data });
    await audit({
      actorId: admin.id,
      action: "school.import",
      targetType: "school",
      meta: { added: data.length, skipped: rows.length - data.length },
    });
    done();
    return { added: data.length, skipped: rows.length - data.length };
  });
}

export async function deleteSchool(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    await db.school.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "school.delete", targetType: "school", targetId: id });
    done();
  }, "Đã xoá trường học.");
}

/* ---------- Kỹ năng ---------- */

const skillSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên kỹ năng").max(60),
  fieldId: z.string().optional().nullable(),
});

export async function upsertSkill(input: z.input<typeof skillSchema> & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const d = skillSchema.parse(input);
    const dupe = await db.skillCatalog.findFirst({
      where: { name: { equals: d.name, mode: "insensitive" }, NOT: input.id ? { id: input.id } : undefined },
    });
    if (dupe) throw new ActionError("Đã có kỹ năng cùng tên.", { name: "Trùng tên" });
    const data = { name: d.name, fieldId: d.fieldId || null };
    const row = input.id
      ? await db.skillCatalog.update({ where: { id: input.id }, data })
      : await db.skillCatalog.create({ data: { ...data, status: "ACTIVE" } });
    await audit({
      actorId: admin.id,
      action: input.id ? "skill.update" : "skill.create",
      targetType: "skill",
      targetId: row.id,
    });
    done();
  }, "Đã lưu kỹ năng.");
}

export async function deleteSkill(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    await db.skillCatalog.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "skill.delete", targetType: "skill", targetId: id });
    done();
  }, "Đã xoá kỹ năng.");
}

/* ---------- Chờ duyệt (mục ứng viên đề xuất) ---------- */

const reviewSchema = z.object({
  kind: z.enum(["field", "school", "skill"]),
  id: z.string().min(1),
  decision: z.enum(["approve", "reject", "merge"]),
  mergeIntoId: z.string().optional(),
});

export async function reviewPending(input: z.input<typeof reviewSchema>) {
  return runAction(
    async () => {
      const admin = await assertAdmin("catalog.manage");
      const d = reviewSchema.parse(input);
      if (d.decision === "merge" && !d.mergeIntoId) throw new ActionError("Chọn mục để gộp vào.");
      if (d.decision === "merge" && d.mergeIntoId === d.id)
        throw new ActionError("Không thể gộp một mục vào chính nó.");
      if (d.decision === "merge" && d.kind !== "skill") {
        const target =
          d.kind === "field"
            ? await db.fieldCategory.findFirst({ where: { id: d.mergeIntoId, status: "ACTIVE" }, select: { id: true } })
            : await db.school.findFirst({ where: { id: d.mergeIntoId, status: "ACTIVE" }, select: { id: true } });
        if (!target) throw new ActionError("Mục gộp vào không tồn tại hoặc chưa được duyệt.");
      }
      if (d.kind === "field") {
        if (d.decision === "approve")
          await db.fieldCategory.update({ where: { id: d.id }, data: { status: "ACTIVE" } });
        else if (d.decision === "reject")
          await db.fieldCategory.update({ where: { id: d.id }, data: { status: "REJECTED" } });
        else {
          const links = await db.candidateField.findMany({ where: { fieldId: d.id } });
          await db.$transaction([
            db.candidateField.createMany({
              data: links.map((l) => ({ profileId: l.profileId, fieldId: d.mergeIntoId! })),
              skipDuplicates: true,
            }),
            db.fieldCategory.delete({ where: { id: d.id } }),
          ]);
        }
      } else if (d.kind === "school") {
        if (d.decision === "approve") await db.school.update({ where: { id: d.id }, data: { status: "ACTIVE" } });
        else if (d.decision === "reject") await db.school.update({ where: { id: d.id }, data: { status: "REJECTED" } });
        else {
          const links = await db.candidateSchool.findMany({ where: { schoolId: d.id } });
          await db.$transaction([
            db.candidateSchool.createMany({
              data: links.map((l) => ({ profileId: l.profileId, schoolId: d.mergeIntoId! })),
              skipDuplicates: true,
            }),
            db.school.delete({ where: { id: d.id } }),
          ]);
        }
      } else {
        if (d.decision === "approve") await db.skillCatalog.update({ where: { id: d.id }, data: { status: "ACTIVE" } });
        else await db.skillCatalog.update({ where: { id: d.id }, data: { status: "REJECTED" } });
      }
      await audit({
        actorId: admin.id,
        action: `catalog.${d.decision}`,
        targetType: d.kind,
        targetId: d.id,
        meta: { mergeIntoId: d.mergeIntoId ?? null },
      });
      done();
    },
    input.decision === "approve" ? "Đã duyệt." : input.decision === "merge" ? "Đã gộp." : "Đã từ chối.",
  );
}

/* ---------- Tỉnh/thành (nơi làm việc của kho tri thức) ---------- */

const REGION_VALUES = ["NORTH", "CENTRAL", "SOUTH"] as const;

const provinceSchema = z.object({
  name: z.string().trim().min(2, "Nhập tên tỉnh/thành").max(80, "Tối đa 80 ký tự"),
  /** Chỉ dùng khi tạo mới; mã của tỉnh đã có không đổi (AI nhập liệu và MCP tham chiếu theo mã). */
  slug: z.string().trim().max(60).optional(),
  region: z.enum(REGION_VALUES).nullish(),
  /** Tên cũ trước sáp nhập, viết tắt (HCM, Sài Gòn...) - dùng để nhận diện khu vực người dùng nói. */
  aliases: z
    .union([z.array(z.string()), z.string()])
    .transform((v) => (Array.isArray(v) ? v : v.split(/[,\n]/)))
    .transform((arr) => arr.map((s) => s.trim()).filter(Boolean))
    .pipe(z.array(z.string().max(60, "Mỗi tên gọi khác tối đa 60 ký tự")).max(40, "Tối đa 40 tên gọi khác"))
    .default([]),
  isRemote: z.boolean().default(false),
});

/** Bỏ trùng tên gọi khác (không dấu) và bỏ tên trùng với tên chính. */
function cleanAliases(name: string, aliases: string[]): string[] {
  const seen = new Set([normalizeVi(name)]);
  return aliases.filter((a) => {
    const k = normalizeVi(a);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function provincesChanged() {
  invalidateKnowledgeCache();
  done();
  revalidatePath("/admin/tri-thuc", "layout");
}

export async function upsertProvince(input: z.input<typeof provinceSchema> & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const d = provinceSchema.parse(input);
    const id = input?.id ? z.string().min(1).max(40).parse(input.id) : undefined;
    const current = id ? await db.province.findUnique({ where: { id }, select: { id: true, slug: true } }) : null;
    if (id && !current) throw new ActionError("Tỉnh/thành không còn tồn tại.");
    const slug = current?.slug ?? slugify(d.slug || d.name, 60);
    if (!slug) throw new ActionError("Tên chưa hợp lệ để tạo mã.", { name: "Tên cần có chữ hoặc số" });
    const dupe = await db.province.findFirst({
      where: {
        OR: [{ slug }, { name: { equals: d.name, mode: "insensitive" } }],
        ...(id ? { NOT: { id } } : {}),
      },
      select: { id: true },
    });
    if (dupe) throw new ActionError("Đã có tỉnh/thành trùng tên hoặc mã.", { name: "Trùng với tỉnh/thành đã có" });
    const data = {
      name: d.name,
      region: d.isRemote ? null : (d.region ?? null),
      aliases: cleanAliases(d.name, d.aliases),
      isRemote: d.isRemote,
    };
    const row = current
      ? await db.province.update({ where: { id: current.id }, data, select: { id: true } })
      : await db.province.create({
          data: { ...data, slug, isActive: true, order: (await db.province.count()) + 1 },
          select: { id: true },
        });
    await audit({
      actorId: admin.id,
      action: current ? "province.update" : "province.create",
      targetType: "province",
      targetId: row.id,
      meta: { aliases: data.aliases.length, region: data.region },
    });
    provincesChanged();
    return { id: row.id };
  }, "Đã lưu tỉnh/thành.");
}

export async function setProvinceActive(input: { id: string; isActive: boolean }) {
  return runAction(
    async () => {
      const admin = await assertAdmin("catalog.manage");
      const d = z.object({ id: z.string().min(1).max(40), isActive: z.boolean() }).parse(input);
      await db.province.update({ where: { id: d.id }, data: { isActive: d.isActive } }).catch(() => {
        throw new ActionError("Tỉnh/thành không còn tồn tại.");
      });
      await audit({
        actorId: admin.id,
        action: d.isActive ? "province.activate" : "province.deactivate",
        targetType: "province",
        targetId: d.id,
      });
      provincesChanged();
    },
    input?.isActive ? "Đã hiện tỉnh/thành." : "Đã ẩn tỉnh/thành.",
  );
}

export async function moveProvince(input: { id: string; direction: "up" | "down" }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const d = z.object({ id: z.string().min(1).max(40), direction: z.enum(["up", "down"]) }).parse(input);
    const all = await db.province.findMany({ orderBy: [{ order: "asc" }, { name: "asc" }], select: { id: true } });
    const i = all.findIndex((p) => p.id === d.id);
    const j = d.direction === "up" ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= all.length) return;
    [all[i], all[j]] = [all[j], all[i]];
    await db.$transaction(all.map((p, idx) => db.province.update({ where: { id: p.id }, data: { order: idx + 1 } })));
    await audit({ actorId: admin.id, action: "province.reorder", targetType: "province", targetId: d.id });
    provincesChanged();
  }, "Đã đổi thứ tự.");
}

/** Xoá chỉ khi chưa được dùng ở đâu (bộ tiêu chí, công ty, nhu cầu tìm việc). Đang dùng → ẩn thay vì xoá. */
export async function deleteProvince(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("catalog.manage");
    const { id } = z.object({ id: z.string().min(1).max(40) }).parse(input);
    const p = await db.province.findUnique({
      where: { id },
      select: { id: true, _count: { select: { criteria: true, companies: true } } },
    });
    if (!p) throw new ActionError("Tỉnh/thành không còn tồn tại.");
    const interests = await db.jobInterest.count({ where: { kind: "PROVINCE", refId: id } });
    if (p._count.criteria || p._count.companies || interests)
      throw new ActionError("Tỉnh/thành đang được dùng nên không xoá được. Bạn chọn Ẩn để ngừng dùng.");
    await db.province.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "province.delete", targetType: "province", targetId: id });
    provincesChanged();
  }, "Đã xoá tỉnh/thành.");
}
