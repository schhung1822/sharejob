"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { assertUser } from "@/server/auth/session";
import { recordConsent } from "@/server/legal";
import { loadUserPartnerConsent } from "./consent";

const schema = z.object({ agree: z.boolean(), hash: z.string().max(100).optional() });

/** Người dùng đồng ý hoặc rút đồng ý được tính vào số liệu gửi đối tác. Rút thì luôn làm được. */
export async function setPartnerConsentAction(input: { agree: boolean; hash?: string }) {
  return runAction(async () => {
    const viewer = await assertUser();
    const { agree, hash } = schema.parse(input);
    const current = await loadUserPartnerConsent(viewer.id);
    if (!current) throw new ActionError("Tài khoản của bạn không đến từ đối tác nào.");

    if (!agree) {
      if (!current.agreed) return;
      await db.$transaction(async (tx) => {
        const before = await tx.acquisition.findUnique({
          where: { userId: viewer.id },
          select: { partnerConsentSlug: true },
        });
        await tx.acquisition.update({ where: { userId: viewer.id }, data: { partnerConsentSlug: null } });
        await recordConsent(viewer.id, "PARTNER_STATS", false, null, tx, before?.partnerConsentSlug ?? undefined);
      });
    } else {
      const offer = current.offer;
      if (!offer) throw new ActionError("Chưa thể ghi nhận lúc này. Bạn thử lại sau nhé.");
      if (hash !== offer.hash) throw new ActionError("Nội dung vừa thay đổi. Bạn tải lại trang rồi đọc lại nhé.");
      await db.$transaction(async (tx) => {
        await tx.acquisition.update({ where: { userId: viewer.id }, data: { partnerConsentSlug: offer.slug } });
        await recordConsent(
          viewer.id,
          "PARTNER_STATS",
          true,
          { version: offer.privacyVersion, contentHash: offer.hash },
          tx,
          offer.slug,
        );
      });
    }
    revalidatePath("/app/quyen-du-lieu");
  }, "Đã lưu lựa chọn của bạn.");
}
