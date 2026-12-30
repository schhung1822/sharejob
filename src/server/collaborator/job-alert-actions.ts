"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import { ALERT_CONSENT_STALE_MESSAGE, jobAlertInputSchema, sameCriteria } from "@/lib/job-alert";
import { RECONSENT_MESSAGE } from "@/lib/job-application";
import { ABROAD } from "@/lib/jobboard";
import { requestMeta } from "@/server/audit";
import { assertUser } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { needsReconsent, recordConsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { ALERT_PATH, alertBlockFor, criteriaOf, loadJobAlertGate } from "./job-alert";
import { dropJobAlert, stopAlertEmail, stopAlertEmailByLink } from "./job-alert-core";
import { verifyAlertOffToken } from "./job-alert-off";
import { lockUser } from "./payout-core";

/**
 * Theo dõi việc của cộng tác viên (đặc tả F-203): lưu tiêu chí, bật tắt email báo việc, xoá tiêu chí. Mọi action tự kiểm
 * tra người gọi; xoá tiêu chí và tắt email luôn làm được, kể cả khi tính năng đang đóng (đó là rút đồng ý).
 */

const CLOSED = "Theo dõi việc chưa mở. Bạn quay lại sau nhé.";
const SAVES_PER_DAY = 30;

function refresh() {
  revalidatePath(ALERT_PATH);
  revalidatePath("/app/cong-tac-vien");
}

export async function saveJobAlertAction(input: unknown) {
  return runAction(async () => {
    const viewer = await assertUser();
    if (!viewer.roles.includes("COLLABORATOR"))
      throw new ActionError("Chức năng này dành cho tài khoản Cộng tác viên.");
    const value = jobAlertInputSchema.parse(input);
    const gate = await loadJobAlertGate();
    if (!gate.open) throw new ActionError(CLOSED);
    const me = await db.collaborator.findUnique({ where: { userId: viewer.id }, select: { status: true } });
    if (me?.status !== "ACTIVE") throw new ActionError("Hồ sơ cộng tác viên của bạn chưa được duyệt.");
    if ((await needsReconsent(viewer.id)).length > 0) throw new ActionError(RECONSENT_MESSAGE);

    // Kênh Tuyển hộ đang đóng thì không theo dõi kênh đó được
    const headhunt = value.headhunt && gate.headhunt;
    if (!headhunt && !value.affiliate) throw new ActionError("Kênh Tuyển hộ chưa mở. Bạn chọn kênh Chia sẻ link nhé.");
    const catalog = await getJobCatalog();
    const fieldSlugs = new Set(catalog.fields.map((f) => f.slug));
    const provinceSlugs = new Set([...catalog.provinces.map((p) => p.slug), ABROAD.slug]);
    if (!value.fields.every((s) => fieldSlugs.has(s)) || !value.provinces.every((s) => provinceSlugs.has(s)))
      throw new ActionError("Có lựa chọn không còn trong danh mục. Bạn tải lại trang rồi chọn lại nhé.");

    const limit = await hitRateLimit(`job-alert-save:${viewer.id}`, "day", SAVES_PER_DAY);
    if (!limit.ok) throw new ActionError("Bạn đổi tiêu chí nhiều lần hôm nay rồi. Bạn thử lại vào ngày mai nhé.");

    const criteria = {
      fields: [...new Set(value.fields)],
      provinces: [...new Set(value.provinces)],
      minCommission: value.minCommission,
      minSalary: value.minSalary,
      headhunt,
      affiliate: value.affiliate,
    };
    const meta = await requestMeta();
    await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      const had = await tx.collaboratorJobAlert.findUnique({ where: { collaboratorId: viewer.id } });
      // Phần email đang đóng: không nhận đồng ý mới, giữ nguyên lựa chọn đã có (tắt thì dùng nút Tắt email)
      const wantEmail = gate.email ? value.email : (had?.email ?? false);
      // Lần đồng ý cũ không còn dùng được khi câu đồng ý đã đổi, hoặc khi người này huỷ nhận email sau lần đồng ý đó.
      // Form hiện ô chưa tích trong các trường hợp này, nên tích lại rồi lưu là một lần đồng ý mới.
      const block = had?.email ? await alertBlockFor(viewer.id, had.consentAt) : null;
      const stale = Boolean(had?.email) && gate.email && (had?.consentHash !== gate.consent.hash || block === "optout");
      const turningOn = gate.email && wantEmail && (!had?.email || stale);
      if (turningOn) {
        // Bật email là một lần đồng ý: máy chủ dựng lại câu và từ chối nếu khác bản người dùng đã đọc
        if (value.consentHash !== gate.consent.hash) throw new ActionError(ALERT_CONSENT_STALE_MESSAGE);
        // Thư từng bị trả lại, bị báo là thư rác hoặc địa chỉ đã yêu cầu không liên hệ: không tự bật lại được
        if ((await alertBlockFor(viewer.id, null)) === "blocked")
          throw new ActionError(
            "Email đăng nhập của bạn đang nằm trong danh sách không nhận email, nên chưa bật email báo việc được. Bạn bỏ tích ô email rồi lưu, và liên hệ hỗ trợ nếu cần.",
          );
      }
      const now = new Date();
      // Đổi tiêu chí hoặc vừa bật email: chỉ báo các việc mở từ lúc này, không dội lại việc cũ
      const restart = turningOn || !had || !sameCriteria(criteriaOf(had), criteria);
      const data = {
        fieldSlugs: criteria.fields,
        provinceSlugs: criteria.provinces,
        minCommission: criteria.minCommission,
        minSalary: criteria.minSalary,
        headhunt: criteria.headhunt,
        affiliate: criteria.affiliate,
        email: wantEmail,
        ...(turningOn ? { consentHash: gate.consent.hash, consentAt: now } : {}),
        ...(restart ? { notifiedAt: now } : {}),
      };
      await tx.collaboratorJobAlert.upsert({
        where: { collaboratorId: viewer.id },
        create: { collaboratorId: viewer.id, ...data },
        update: data,
      });
      if (turningOn)
        await recordConsent(
          viewer.id,
          "COLLABORATOR_JOB_ALERT",
          true,
          { version: gate.privacyVersion, contentHash: gate.consent.hash },
          tx,
          "job-alert",
        );
      else if (had?.email && !wantEmail)
        await tx.consentRecord.create({
          data: {
            userId: viewer.id,
            subjectRef: subjectRef(viewer.id),
            type: "COLLABORATOR_JOB_ALERT",
            granted: false,
            refId: "job-alert",
            contentHash: had.consentHash,
            channel: "web",
            ip: meta.ip,
            userAgent: meta.userAgent,
          },
        });
    });
    refresh();
  }, "Đã lưu tiêu chí theo dõi.");
}

/** Tắt email báo việc (giữ tiêu chí). Là rút đồng ý nên luôn làm được, kể cả khi tính năng đang đóng. */
export async function stopJobAlertEmailAction() {
  return runAction(async () => {
    const viewer = await assertUser();
    const meta = await requestMeta();
    await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      await stopAlertEmail(tx, viewer.id, "web", meta);
    });
    refresh();
    revalidatePath("/app/thong-bao");
  }, "Đã tắt email báo việc.");
}

/** Xoá tiêu chí theo dõi (kèm tắt email). Luôn làm được, kể cả khi tính năng đang đóng. */
export async function deleteJobAlertAction() {
  return runAction(async () => {
    const viewer = await assertUser();
    const meta = await requestMeta();
    await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      await dropJobAlert(tx, viewer.id, "web", meta);
    });
    refresh();
  }, "Đã xoá tiêu chí theo dõi.");
}

/**
 * Tắt email báo việc bằng link trong email, KHÔNG cần đăng nhập: người gọi được xác định bằng mã có chữ ký trong link
 * (chỉ làm được đúng việc này, cho đúng tài khoản đó). Mã đúng thì luôn báo "đã tắt", kể cả khi email vốn đã tắt hoặc
 * tài khoản không còn, để link không cho biết gì về tài khoản.
 */
export async function stopJobAlertByLinkAction(input: unknown) {
  return runAction(async () => {
    const { token } = z.object({ token: z.string().max(200) }).parse(input);
    const userId = verifyAlertOffToken(token);
    if (!userId) throw new ActionError("Liên kết tắt email không hợp lệ.");
    await stopAlertEmailByLink(userId);
  }, "Đã tắt email báo việc.");
}
