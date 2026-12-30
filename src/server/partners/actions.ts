"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { runAction } from "@/lib/action";
import { encrypt, hmac, randomToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { PARTNERS } from "@/lib/handbook";
import { assertAdmin } from "@/server/auth/session";
import { audit } from "@/server/audit";
import { setSetting } from "@/server/settings";

/** Link báo cáo đưa số liệu ra ngoài và cài đặt báo cáo: cần quyền settings.manage. Trang đối tác khai cứng trong mã. */

const slugSchema = z.enum(PARTNERS.map((p) => p.slug) as [string, ...string[]]);

/** Tạo link báo cáo mới; link cũ (nếu có) hết dùng ngay. */
export async function createReportLinkAction(slug: string) {
  return runAction(async () => {
    const admin = await assertAdmin("settings.manage");
    const partner = slugSchema.parse(slug);
    const token = randomToken(24);
    const data = { keyHash: hmac(token), keyEnc: encrypt(token), createdAt: new Date() };
    await db.partnerReportKey.upsert({ where: { slug: partner }, create: { slug: partner, ...data }, update: data });
    await audit({ actorId: admin.id, action: "partner.report_key", targetType: "partner", targetId: partner });
    revalidatePath("/admin/doi-tac");
  }, "Đã tạo link báo cáo.");
}

export async function revokeReportLinkAction(slug: string) {
  return runAction(async () => {
    const admin = await assertAdmin("settings.manage");
    const partner = slugSchema.parse(slug);
    await db.partnerReportKey.deleteMany({ where: { slug: partner } });
    await audit({ actorId: admin.id, action: "partner.report_revoke", targetType: "partner", targetId: partner });
    revalidatePath("/admin/doi-tac");
  }, "Đã thu hồi link báo cáo.");
}

export async function saveReportSettingsAction(input: { reportEnabled: boolean; minGroupSize: number }) {
  return runAction(async () => {
    const admin = await assertAdmin("settings.manage");
    await setSetting("partners", input, admin.id);
    await audit({
      actorId: admin.id,
      action: "settings.update",
      targetType: "setting",
      targetId: "partners",
      meta: { keys: ["reportEnabled", "minGroupSize"] },
    });
    revalidatePath("/admin/doi-tac");
  }, "Đã lưu cài đặt báo cáo.");
}
