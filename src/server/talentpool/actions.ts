"use server";

import { revalidatePath } from "next/cache";
import { ActionError, runAction } from "@/lib/action";
import { db } from "@/lib/db";
import { RECONSENT_MESSAGE } from "@/lib/job-application";
import {
  POOL_CONSENT_STALE_MESSAGE,
  POOL_PATH,
  poolExpiry,
  poolState,
  TALENT_POOL_SCOPE,
  talentPoolInputSchema,
} from "@/lib/talent-pool";
import { requestMeta } from "@/server/audit";
import { assertUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { needsReconsent, recordConsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { dropTalentPool, lockPoolUser } from "./core";
import { loadTalentPoolGate } from "./gate";

/**
 * Kho ứng viên (đặc tả F-306), phía ứng viên: tham gia / gia hạn / đổi lựa chọn và rời kho. Mọi action tự kiểm tra người
 * gọi. Rời kho là rút đồng ý nên luôn làm được, kể cả khi tính năng đang đóng.
 */

const CLOSED = "Kho ứng viên chưa mở. Bạn quay lại sau nhé.";
const SAVES_PER_DAY = 20;

function refresh() {
  revalidatePath(POOL_PATH);
  revalidatePath("/app/cham-cv");
  revalidatePath("/app/quyen-du-lieu");
}

/**
 * Lưu lựa chọn (tình trạng tìm việc, ngành, nơi làm việc). Chưa tham gia, đã hết hạn hoặc đồng ý theo phạm vi cũ thì bắt
 * buộc tích ô đồng ý; đang tham gia mà tích ô thì tính là gia hạn. Mỗi lần tích ghi một `ConsentRecord` kèm mã băm của câu.
 */
export async function saveTalentPoolAction(input: unknown) {
  // Đặt trong đối tượng để TypeScript không thu hẹp kiểu qua hàm gọi lại
  const outcome = { kind: "saved" as "saved" | "joined" | "renewed" };
  const result = await runAction(async () => {
    const viewer = await assertUser();
    if (!viewer.roles.includes("CANDIDATE")) throw new ActionError("Chức năng này dành cho tài khoản Ứng viên.");
    const value = talentPoolInputSchema.parse(input);
    const gate = await loadTalentPoolGate();
    if (!gate.open) throw new ActionError(CLOSED);
    if ((await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);
    if (!viewer.hasProfile)
      throw new ActionError("Bạn lưu hồ sơ trước đã: kho ứng viên dùng chính hồ sơ bạn lưu trên sharejob.vn.");

    const catalog = await getJobCatalog();
    const fieldSlugs = new Set(catalog.fields.map((f) => f.slug));
    const provinceSlugs = new Set(catalog.provinces.map((p) => p.slug));
    if (!value.fields.every((s) => fieldSlugs.has(s)) || !value.provinces.every((s) => provinceSlugs.has(s)))
      throw new ActionError("Có lựa chọn không còn trong danh mục. Bạn tải lại trang rồi chọn lại nhé.");

    const limit = await hitRateLimit(`talent-pool-save:${viewer.id}`, "day", SAVES_PER_DAY);
    if (!limit.ok) throw new ActionError("Bạn đổi lựa chọn nhiều lần hôm nay rồi. Bạn thử lại vào ngày mai nhé.");

    const now = new Date();
    await db.$transaction(async (tx) => {
      await lockPoolUser(tx, viewer.id);
      const had = await tx.talentPoolEntry.findUnique({
        where: { userId: viewer.id },
        select: { scope: true, expiresAt: true },
      });
      const valid = had !== null && poolState(had, now) === "active";
      // Không có lần đồng ý nào còn dùng được thì bắt buộc tích; còn dùng được mà vẫn tích thì là gia hạn
      if (!valid && !value.agree) throw new ActionError("Bạn tích ô đồng ý để tham gia kho ứng viên nhé.");
      if (value.agree && value.consentHash !== gate.consent.hash) throw new ActionError(POOL_CONSENT_STALE_MESSAGE);
      const choices = {
        seeking: value.seeking,
        fieldSlugs: [...new Set(value.fields)],
        provinceSlugs: [...new Set(value.provinces)],
      };
      if (!value.agree) {
        await tx.talentPoolEntry.update({ where: { userId: viewer.id }, data: choices });
        return;
      }
      outcome.kind = valid ? "renewed" : "joined";
      const consent = {
        consentHash: gate.consent.hash,
        termsVersion: gate.termsVersion,
        privacyVersion: gate.privacyVersion,
        scope: TALENT_POOL_SCOPE,
        confirmedAt: now,
        expiresAt: poolExpiry(now, gate.months),
      };
      await tx.talentPoolEntry.upsert({
        where: { userId: viewer.id },
        create: { userId: viewer.id, ...choices, ...consent },
        update: { ...choices, ...consent },
      });
      await recordConsent(
        viewer.id,
        "TALENT_POOL",
        true,
        { version: gate.privacyVersion, contentHash: gate.consent.hash },
        tx,
        "talent-pool",
      );
    });
    refresh();
  }, "Đã lưu lựa chọn của bạn.");
  if (result.ok && outcome.kind === "renewed") result.message = "Đã gia hạn và lưu lựa chọn của bạn.";
  if (result.ok && outcome.kind === "joined") result.message = "Bạn đã tham gia kho ứng viên.";
  return result;
}

/** Rời kho ứng viên: xoá dòng tham gia và nhật ký mở xem, ghi bản rút đồng ý. Luôn làm được. */
export async function leaveTalentPoolAction() {
  return runAction(async () => {
    const viewer = await assertUser();
    const meta = await requestMeta();
    await db.$transaction(async (tx) => {
      await lockPoolUser(tx, viewer.id);
      await dropTalentPool(tx, viewer.id, "web", meta);
    });
    refresh();
  }, "Bạn đã rời kho ứng viên. Hồ sơ của bạn không còn trong kho.");
}
