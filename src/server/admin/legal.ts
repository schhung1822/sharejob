"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { ActionError, runAction } from "@/lib/action";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { hashContent, LEGAL_META } from "@/server/legal";
import { interpolateLegal } from "@/server/settings";
import { formatDate, isDayKey, vnDayStart } from "@/lib/format";
import { sendTransactional } from "@/server/messaging/transactional";

const TYPES = ["TERMS", "PRIVACY", "COOKIE", "AI_NOTICE", "MARKETING"] as const;
const VERSION = /^\d+\.\d+\.\d+$/;

function bump(v: string) {
  const [a, b] = v.split(".").map(Number);
  return `${a}.${(b ?? 0) + 1}.0`;
}

export async function createLegalDraft(input: { type: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("legal.manage");
    const type = z.enum(TYPES).parse(input.type);
    const existingDraft = await db.legalDocument.findFirst({ where: { type, status: "DRAFT" } });
    if (existingDraft) return { id: existingDraft.id };
    const base = await db.legalDocument.findFirst({ where: { type }, orderBy: { createdAt: "desc" } });
    let version = base ? bump(base.version) : "1.0.0";
    while (await db.legalDocument.findUnique({ where: { type_version: { type, version } } })) version = bump(version);
    const content =
      base?.content ?? `# ${LEGAL_META[type].title}\n\nPhiên bản {{doc.version}} · Hiệu lực từ {{doc.effectiveAt}}\n`;
    const doc = await db.legalDocument.create({
      data: {
        type,
        version,
        title: base?.title ?? LEGAL_META[type].title,
        content,
        contentHash: hashContent(content),
        material: false,
        status: "DRAFT",
        createdBy: admin.id,
      },
    });
    await audit({
      actorId: admin.id,
      action: "legal.draft.create",
      targetType: "legal",
      targetId: doc.id,
      meta: { type, version },
    });
    revalidatePath("/admin/chinh-sach");
    return { id: doc.id };
  });
}

const draftSchema = z.object({
  id: z.string().min(1),
  version: z.string().trim().regex(VERSION, "Phiên bản dạng 1.2.0"),
  title: z.string().trim().min(3).max(120),
  content: z.string().min(50, "Nội dung quá ngắn").max(200_000),
  summary: z.string().trim().max(500).optional().nullable(),
  material: z.boolean().default(false),
  effectiveAt: z
    .string()
    .optional()
    .nullable()
    .refine((v) => !v || isDayKey(v.slice(0, 10)), "Ngày hiệu lực không hợp lệ"),
});

export async function saveLegalDraft(input: z.input<typeof draftSchema>) {
  return runAction(async () => {
    const admin = await assertAdmin("legal.manage");
    const d = draftSchema.parse(input);
    const doc = await db.legalDocument.findUnique({ where: { id: d.id } });
    if (!doc || doc.status !== "DRAFT") throw new ActionError("Chỉ sửa được bản nháp.");
    const clash = await db.legalDocument.findFirst({
      where: { type: doc.type, version: d.version, NOT: { id: doc.id } },
    });
    if (clash) throw new ActionError("Số phiên bản đã tồn tại.", { version: "Đã tồn tại" });
    if (d.material && !d.summary)
      throw new ActionError("Thay đổi trọng yếu cần tóm tắt thay đổi để hiển thị cho người dùng.", {
        summary: "Bắt buộc",
      });
    const effectiveAt = d.effectiveAt ? vnDayStart(d.effectiveAt.slice(0, 10)) : null;
    await db.legalDocument.update({
      where: { id: doc.id },
      data: {
        version: d.version,
        title: d.title,
        content: d.content,
        contentHash: hashContent(d.content),
        summary: d.summary || null,
        material: d.material,
        effectiveAt,
      },
    });
    await audit({ actorId: admin.id, action: "legal.draft.save", targetType: "legal", targetId: doc.id });
    revalidatePath(`/admin/chinh-sach/${doc.id}`);
  }, "Đã lưu bản nháp.");
}

export async function previewLegal(input: { content: string; version: string; effectiveAt?: string | null }) {
  return runAction(async () => {
    await assertAdmin("legal.manage");
    const d = z
      .object({
        content: z.string().max(200_000),
        version: z.string().max(20),
        effectiveAt: z.string().optional().nullable(),
      })
      .parse(input);
    const eff = (d.effectiveAt && vnDayStart(d.effectiveAt.slice(0, 10))) || new Date();
    return interpolateLegal(d.content, {
      "doc.version": d.version,
      "doc.effectiveAt": formatDate(eff),
    });
  });
}

async function notifyPolicyUpdate(docTitle: string, version: string, summary: string) {
  let cursor: string | undefined;
  for (;;) {
    const users = await db.user.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
      take: 500,
      orderBy: { id: "asc" },
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (!users.length) break;
    for (const u of users)
      await sendTransactional(u.id, "policy_update", { docTitle, version, changeSummary: summary });
    cursor = users[users.length - 1].id;
  }
}

/** Báo trước 7 ngày với thay đổi trọng yếu (Chính sách bảo mật mục 12 / Điều khoản mục 10). */
const MATERIAL_NOTICE_DAYS = 7;

function defaultEffectiveAt(material: boolean, now: Date): Date {
  return material ? new Date(now.getTime() + MATERIAL_NOTICE_DAYS * 86_400_000) : now;
}

export async function publishLegal(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("legal.manage");
    const id = z.string().min(1).parse(input.id);
    const doc = await db.legalDocument.findUnique({ where: { id } });
    if (!doc || doc.status !== "DRAFT") throw new ActionError("Chỉ công bố được bản nháp.");
    if (doc.material && !doc.summary) throw new ActionError("Thay đổi trọng yếu cần tóm tắt thay đổi.");
    const now = new Date();
    await db.$transaction([
      db.legalDocument.updateMany({ where: { type: doc.type, status: "PUBLISHED" }, data: { status: "ARCHIVED" } }),
      db.legalDocument.update({
        where: { id },
        data: {
          status: "PUBLISHED",
          publishedAt: now,
          effectiveAt: doc.effectiveAt ?? defaultEffectiveAt(doc.material, now),
          contentHash: hashContent(doc.content),
        },
      }),
    ]);
    await audit({
      actorId: admin.id,
      action: "legal.publish",
      targetType: "legal",
      targetId: id,
      meta: { type: doc.type, version: doc.version, material: doc.material },
    });
    if (doc.material) {
      void notifyPolicyUpdate(doc.title, doc.version, doc.summary ?? "").catch((e) =>
        console.error("[legal] gửi thông báo thay đổi lỗi:", e instanceof Error ? e.message : e),
      );
    }
    revalidatePath("/admin/chinh-sach");
    revalidatePath(LEGAL_META[doc.type].path);
  }, "Đã công bố phiên bản mới.");
}

export async function deleteLegalDraft(input: { id: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("legal.manage");
    const id = z.string().min(1).parse(input.id);
    const doc = await db.legalDocument.findUnique({ where: { id } });
    if (!doc || doc.status !== "DRAFT") throw new ActionError("Chỉ xoá được bản nháp.");
    await db.legalDocument.delete({ where: { id } });
    await audit({ actorId: admin.id, action: "legal.draft.delete", targetType: "legal", targetId: id });
    revalidatePath("/admin/chinh-sach");
    return { redirectTo: "/admin/chinh-sach" };
  }, "Đã xoá bản nháp.");
}
