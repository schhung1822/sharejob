"use server";

import { z } from "zod";
import { ID_NUMBER_MESSAGE, findIdNumberPath } from "@/lib/sensitive-id";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { normalizeVi } from "@/lib/crypto";
import { ActionError, runAction } from "@/lib/action";
import { assertUser } from "@/server/auth/session";
import { getProfile, saveProfile } from "./repo";
import { profileSchema } from "./schema";
import { compressAvatar } from "./avatar";
import { trackServerEvent } from "@/server/tracking/server-events";

// Ảnh gửi lên (đã thu nhỏ ở trình duyệt) tối đa ~6MB; máy chủ luôn nén lại - xem ./avatar.ts
const MAX_AVATAR_CHARS = 8_200_000;

const saveSchema = z.object({
  profile: z.unknown(),
  avatar: z.union([z.string().max(MAX_AVATAR_CHARS, "Ảnh quá lớn. Bạn chọn ảnh dưới 6MB nhé."), z.null()]).optional(),
});

export async function saveProfileAction(input: z.input<typeof saveSchema>) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { profile: raw, avatar } = saveSchema.parse(input);
    const profile = profileSchema.parse(raw);
    const idHit = findIdNumberPath(profile);
    if (idHit !== null) throw new ActionError(ID_NUMBER_MESSAGE, { [idHit]: ID_NUMBER_MESSAGE });
    const avatarToSave = avatar ? await compressAvatar(avatar) : avatar;
    // Lĩnh vực: chỉ ACTIVE hoặc mục chờ duyệt do chính người dùng đề xuất
    const allowedFields = await db.fieldCategory.count({
      where: {
        id: { in: profile.fieldIds },
        OR: [{ status: "ACTIVE" }, { status: "PENDING", suggestedBy: viewer.id }],
      },
    });
    if (allowedFields !== new Set(profile.fieldIds).size)
      throw new ActionError("Lĩnh vực đã chọn không hợp lệ. Bạn chọn lại nhé.");
    const before = await db.candidateProfile.findUnique({ where: { userId: viewer.id }, select: { isComplete: true } });
    const saved = await saveProfile(viewer.id, profile, avatarToSave);
    const eventId = before?.isComplete ? null : await trackServerEvent("profile_completed", { userId: viewer.id });
    revalidatePath("/app", "layout");
    return { completeness: saved.completeness, eventId };
  }, "Đã lưu hồ sơ.");
}

type SchoolOption = { id: string; name: string; shortName: string | null; city: string | null; pending: boolean };

export async function searchSchoolsAction(query: string) {
  return runAction<SchoolOption[]>(async () => {
    const viewer = await assertUser();
    const q = normalizeVi(
      z
        .string()
        .max(80)
        .parse(query ?? ""),
    );
    const rows = await db.school.findMany({
      where: { OR: [{ status: "ACTIVE" }, { status: "PENDING", suggestedBy: viewer.id }] },
      select: { id: true, name: true, shortName: true, city: true, status: true },
      orderBy: { name: "asc" },
    });
    const tokens = q.split(/\s+/).filter(Boolean);
    const scored = rows
      .map((r) => {
        const hay = normalizeVi(`${r.name} ${r.shortName ?? ""} ${r.city ?? ""}`);
        const ok = tokens.every((t) => hay.includes(t));
        const starts = r.shortName && normalizeVi(r.shortName) === q ? 2 : normalizeVi(r.name).startsWith(q) ? 1 : 0;
        return { r, ok, starts };
      })
      .filter((x) => x.ok)
      .sort((a, b) => b.starts - a.starts)
      .slice(0, 20);
    return scored.map(({ r }) => ({
      id: r.id,
      name: r.name,
      shortName: r.shortName,
      city: r.city,
      pending: r.status === "PENDING",
    }));
  });
}

const suggestSchema = z.string().trim().min(3, "Tên quá ngắn").max(160, "Tên quá dài");

async function pendingCount(userId: string) {
  const [s, f] = await Promise.all([
    db.school.count({ where: { suggestedBy: userId, status: "PENDING" } }),
    db.fieldCategory.count({ where: { suggestedBy: userId, status: "PENDING" } }),
  ]);
  return s + f;
}

export async function suggestSchoolAction(name: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const clean = suggestSchema.parse(name);
    const norm = normalizeVi(clean);
    const all = await db.school.findMany({
      where: { status: { not: "REJECTED" } },
      select: { id: true, name: true, status: true },
    });
    const dup = all.find((s) => normalizeVi(s.name) === norm);
    if (dup) return { id: dup.id, name: dup.name, pending: dup.status === "PENDING" };
    if ((await pendingCount(viewer.id)) >= 10)
      throw new ActionError("Bạn đã đề xuất nhiều mục đang chờ duyệt. Vui lòng chờ admin duyệt nhé.");
    const s = await db.school.create({ data: { name: clean, status: "PENDING", suggestedBy: viewer.id } });
    return { id: s.id, name: s.name, pending: true };
  }, "Đã gửi đề xuất trường học - admin sẽ duyệt.");
}

export async function suggestFieldAction(name: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const clean = z.string().trim().min(2, "Tên quá ngắn").max(60, "Tên quá dài").parse(name);
    const norm = normalizeVi(clean);
    const all = await db.fieldCategory.findMany({
      where: { status: { not: "REJECTED" } },
      select: { id: true, name: true, status: true, suggestedBy: true },
    });
    const dup = all.find((f) => normalizeVi(f.name) === norm && (f.status === "ACTIVE" || f.suggestedBy === viewer.id));
    if (dup) return { id: dup.id, name: dup.name, pending: dup.status === "PENDING" };
    if ((await pendingCount(viewer.id)) >= 10)
      throw new ActionError("Bạn đã đề xuất nhiều mục đang chờ duyệt. Vui lòng chờ admin duyệt nhé.");
    const slug = `${
      norm
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || "linh-vuc"
    }-${Date.now().toString(36)}`;
    const f = await db.fieldCategory.create({
      data: { name: clean, slug, status: "PENDING", suggestedBy: viewer.id, order: 999 },
    });
    return { id: f.id, name: f.name, pending: true };
  }, "Đã gửi đề xuất lĩnh vực - admin sẽ duyệt.");
}

/** Dùng cho form sửa nhanh ở bước 3 của wizard. */
export async function getMyProfileCompleteness() {
  return runAction(async () => {
    const viewer = await assertUser();
    const p = await getProfile(viewer.id);
    return { completeness: p?.completeness ?? 0, isComplete: Boolean(p?.isComplete) };
  });
}
