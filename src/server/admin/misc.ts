"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { FEEDBACK_STATUSES, TAG_COLORS } from "./constants";

/* ---------- Thẻ ứng viên ---------- */

const tagSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên thẻ").max(40),
  color: z.enum(TAG_COLORS).default("neutral"),
});

export async function upsertTag(input: { id?: string; name: string; color: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const data = tagSchema.parse(input);
    const dupe = await db.tag.findFirst({
      where: { name: { equals: data.name, mode: "insensitive" }, NOT: input.id ? { id: input.id } : undefined },
    });
    if (dupe) throw new ActionError("Đã có thẻ cùng tên.", { name: "Đã có thẻ cùng tên" });
    const tag = input.id ? await db.tag.update({ where: { id: input.id }, data }) : await db.tag.create({ data });
    await audit({
      actorId: admin.id,
      action: input.id ? "tag.update" : "tag.create",
      targetType: "tag",
      targetId: tag.id,
    });
    revalidatePath("/admin/the");
    return { id: tag.id };
  }, "Đã lưu thẻ.");
}

export async function deleteTag(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.edit");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    await db.tag.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "tag.delete", targetType: "tag", targetId: id });
    revalidatePath("/admin/the");
  }, "Đã xoá thẻ.");
}

/* ---------- CV & JD ---------- */

export async function adminDeleteCv(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("candidates.delete");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    const cv = await db.cvDocument.findUnique({ where: { id }, select: { userId: true } });
    if (!cv) throw new ActionError("CV không còn tồn tại.");
    await db.cvDocument.delete({ where: { id } });
    await audit({
      actorId: admin.id,
      action: "cv.delete",
      targetType: "cv",
      targetId: id,
      meta: { userId: cv.userId },
    });
    revalidatePath("/admin/cv");
  }, "Đã xoá CV.");
}

/* ---------- Phản hồi nội dung ---------- */


export async function setFeedbackStatus(input: { id: string; status: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("feedback.manage");
    const data = z.object({ id: z.string().min(1), status: z.enum(FEEDBACK_STATUSES) }).parse(input);
    await db.contentFeedback.update({ where: { id: data.id }, data: { status: data.status } });
    await audit({
      actorId: admin.id,
      action: "feedback.status",
      targetType: "feedback",
      targetId: data.id,
      meta: { status: data.status },
    });
    revalidatePath("/admin/phan-hoi");
  }, "Đã cập nhật trạng thái.");
}

/* ---------- Thông báo (ticker) & hướng dẫn ---------- */

const annSchema = z.object({
  message: z.string().trim().min(3, "Nhập nội dung").max(240),
  level: z.enum(["info", "warning"]).default("info"),
  audience: z.enum(["CANDIDATE", "ADMIN", "ALL"]).default("ALL"),
  isActive: z.boolean().default(true),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
});

function toDate(v?: string | null) {
  if (!v) return null;
  const d = new Date(v.length <= 16 ? `${v}:00+07:00` : v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function upsertAnnouncement(input: z.input<typeof annSchema> & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const d = annSchema.parse(input);
    const data = { ...d, startsAt: toDate(d.startsAt), endsAt: toDate(d.endsAt) };
    if (data.startsAt && data.endsAt && data.endsAt < data.startsAt)
      throw new ActionError("Thời điểm kết thúc phải sau thời điểm bắt đầu.");
    const row = input.id
      ? await db.announcement.update({ where: { id: input.id }, data })
      : await db.announcement.create({ data });
    await audit({
      actorId: admin.id,
      action: input.id ? "announcement.update" : "announcement.create",
      targetType: "announcement",
      targetId: row.id,
    });
    revalidatePath("/admin/noi-dung");
    revalidatePath("/admin", "layout");
  }, "Đã lưu thông báo.");
}

export async function deleteAnnouncement(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    await db.announcement.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "announcement.delete", targetType: "announcement", targetId: id });
    revalidatePath("/admin/noi-dung");
  }, "Đã xoá thông báo.");
}

const helpSchema = z.object({
  routeKey: z
    .string()
    .trim()
    .regex(/^[a-z]+(\.[a-z0-9-]+)+$/, "Khoá dạng candidate.create hoặc admin.candidates")
    .max(80),
  title: z.string().trim().min(2).max(120),
  content: z.string().trim().min(2).max(20000),
});

export async function upsertHelpArticle(input: z.input<typeof helpSchema> & { id?: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const data = helpSchema.parse(input);
    const dupe = await db.helpArticle.findUnique({ where: { routeKey: data.routeKey } });
    if (dupe && dupe.id !== input.id)
      throw new ActionError("Khoá trang này đã có hướng dẫn.", { routeKey: "Đã tồn tại" });
    const row = input.id
      ? await db.helpArticle.update({ where: { id: input.id }, data })
      : await db.helpArticle.create({ data });
    await audit({ actorId: admin.id, action: "help.save", targetType: "help", targetId: row.id });
    revalidatePath("/admin/noi-dung");
  }, "Đã lưu hướng dẫn.");
}

export async function deleteHelpArticle(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("content.manage");
    const { id } = z.object({ id: z.string().min(1) }).parse(input);
    await db.helpArticle.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "help.delete", targetType: "help", targetId: id });
    revalidatePath("/admin/noi-dung");
  }, "Đã xoá hướng dẫn.");
}
