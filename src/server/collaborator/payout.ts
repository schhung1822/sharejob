"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { ActionError, runAction } from "@/lib/action";
import { withholdingVnd } from "@/lib/collaborator";
import { encryptJson, subjectRef } from "@/lib/crypto";
import { db } from "@/lib/db";
import {
  PAYEE_CONSENT_STALE_MESSAGE,
  WITHDRAW_BLOCK_MESSAGES,
  normalizeAccountNumber,
  normalizeHolder,
  parseBanks,
  payeeConsentText,
  payeeHint,
  payeeInputSchema,
  requestWithdrawalSchema,
  walletView,
  withdrawBlock,
} from "@/lib/payout";
import { formatCurrency } from "@/lib/format";
import { audit, requestMeta } from "@/server/audit";
import { assertUser, type Viewer } from "@/server/auth/session";
import { hashContent, needsReconsent, recordConsent } from "@/server/legal";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { dropJobAlert } from "./job-alert-core";
import { notifyCollaborator, notifyStaffOfWithdrawal } from "./notify";
import { releaseOrphanedApplications } from "./release";
import { cancelPendingWithdrawals, countOwedMilestones, lockUser, readOwnPayee, removePayee } from "./payout-core";
import { PAYOUT_CLOSED_MESSAGES, loadPayoutGate } from "./payout-gate";

/**
 * Thao tác của cộng tác viên với ví: tài khoản nhận tiền, yêu cầu rút, huỷ yêu cầu, rời chương trình.
 * Mọi hàm export là endpoint công khai: đều bắt đầu bằng kiểm tra đăng nhập + vai trò và validate dữ liệu; chỉ đụng dữ
 * liệu của chính người gọi. Không có AI trong phần này.
 */

const WALLET = "/app/cong-tac-vien/vi";
const idSchema = z.string().regex(/^[a-z0-9]{10,40}$/i, "Mã không hợp lệ.");

function refresh() {
  revalidatePath("/app/cong-tac-vien", "layout");
  revalidatePath("/app/quyen-du-lieu");
  revalidatePath("/admin/cong-tac-vien");
}

/** Đã đăng nhập, có vai trò Cộng tác viên và đã đăng ký chương trình. */
async function assertMember(): Promise<{ viewer: Viewer; status: "PENDING" | "ACTIVE" | "SUSPENDED" }> {
  const viewer = await assertUser();
  if (!viewer.roles.includes("COLLABORATOR")) throw new ActionError("Chức năng này dành cho tài khoản Cộng tác viên.");
  const member = await db.collaborator.findUnique({ where: { userId: viewer.id }, select: { status: true } });
  if (!member) throw new ActionError("Bạn chưa đăng ký chương trình cộng tác viên.");
  return { viewer, status: member.status };
}

/** Lưu (hoặc thay) tài khoản nhận tiền của chính mình. Mỗi lần lưu là một lần đồng ý mới. */
export async function savePayeeAction(input: unknown) {
  return runAction(async () => {
    const { viewer } = await assertMember();
    const v = payeeInputSchema.parse(input);
    const gate = await loadPayoutGate();
    if (!gate.open) throw new ActionError(PAYOUT_CLOSED_MESSAGES[gate.reason]);
    if ((await needsReconsent(viewer.id)).length > 0)
      throw new ActionError("Bạn đồng ý bản Điều khoản và Chính sách bảo mật mới nhất trước nhé.");
    // Máy chủ dựng lại câu đồng ý: khác bản người dùng đã đọc thì không ghi nhận
    const hash = hashContent(payeeConsentText(gate.company));
    if (v.consentHash !== hash) throw new ActionError(PAYEE_CONSENT_STALE_MESSAGE);
    const bank = parseBanks(gate.cfg.banks).find((b) => b === v.bank);
    if (!bank) throw new ActionError("Ngân hàng này không còn trong danh sách.", { bank: "Chọn lại ngân hàng." });
    const number = normalizeAccountNumber(v.number);
    if (!number) throw new ActionError("Số tài khoản chưa đúng.", { number: "Số tài khoản gồm 6 đến 19 chữ số." });
    const quota = await hitRateLimit(`payee-save:${viewer.id}`, "day", 5);
    if (!quota.ok)
      throw new ActionError("Bạn đổi tài khoản nhận tiền quá nhiều lần hôm nay. Bạn thử lại vào ngày mai.");
    const account = { bank, number, holder: normalizeHolder(v.holder) };
    const replaced = await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      // Đang có yêu cầu chờ chuyển khoản thì không đổi nơi nhận: tránh tiền đi sang tài khoản người rút chưa từng thấy
      const pending = await tx.withdrawal.count({ where: { collaboratorId: viewer.id, status: "PENDING" } });
      if (pending) throw new ActionError("Bạn huỷ yêu cầu rút đang chờ rồi mới đổi tài khoản nhận tiền nhé.");
      const before = await tx.collaboratorPayee.findUnique({ where: { userId: viewer.id }, select: { userId: true } });
      const data = { accountEnc: encryptJson(account), consentHash: hash, savedAt: new Date() };
      await tx.collaboratorPayee.upsert({
        where: { userId: viewer.id },
        create: { userId: viewer.id, ...data },
        update: data,
      });
      await recordConsent(
        viewer.id,
        "COLLABORATOR_PAYEE",
        true,
        { version: gate.privacyVersion, contentHash: hash },
        tx,
        "payee",
      );
      return before !== null;
    });
    // Nhật ký không có tên ngân hàng, số tài khoản hay tên chủ tài khoản
    await audit({
      actorId: viewer.id,
      action: replaced ? "collaborator.payee.replace" : "collaborator.payee.save",
      targetType: "user",
      targetId: viewer.id,
    });
    // Báo về email của tài khoản: người bị chiếm tài khoản biết ngay nơi nhận tiền vừa bị đổi
    await notifyCollaborator(viewer.id, { kind: "payee_changed" });
    refresh();
  }, "Đã lưu tài khoản nhận tiền.");
}

/** Xoá tài khoản nhận tiền (rút đồng ý). Luôn làm được, kể cả khi chức năng rút tiền đang đóng. */
export async function deletePayeeAction() {
  return runAction(async () => {
    const viewer = await assertUser();
    const removed = await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      return removePayee(tx, viewer.id, "web");
    });
    if (!removed) throw new ActionError("Bạn chưa lưu tài khoản nhận tiền nào.");
    await audit({ actorId: viewer.id, action: "collaborator.payee.delete", targetType: "user", targetId: viewer.id });
    refresh();
  }, "Đã xoá tài khoản nhận tiền. Yêu cầu rút đang chờ (nếu có) đã được huỷ.");
}

/** Gửi yêu cầu rút toàn bộ số đang khả dụng. Thuế tính trên cả lần chi. */
export async function requestWithdrawalAction(input: unknown) {
  return runAction(async () => {
    const { viewer, status } = await assertMember();
    const v = requestWithdrawalSchema.parse(input);
    const [gate, taxRules] = await Promise.all([loadPayoutGate(), getSetting("collaborator")]);
    if (!gate.open) throw new ActionError(PAYOUT_CLOSED_MESSAGES[gate.reason]);
    if ((await needsReconsent(viewer.id)).length > 0)
      throw new ActionError("Bạn đồng ý bản Điều khoản và Chính sách bảo mật mới nhất trước nhé.");
    const quota = await hitRateLimit(`withdraw:${viewer.id}`, "day", 5);
    if (!quota.ok) throw new ActionError("Bạn gửi yêu cầu rút quá nhiều lần hôm nay. Bạn thử lại vào ngày mai.");
    const minVnd = gate.cfg.minThousand * 1000;
    const now = new Date();
    let created: { id: string; grossVnd: number; items: number };
    try {
      created = await db.$transaction(async (tx) => {
        await lockUser(tx, viewer.id);
        const [payee, identity, pending, placements] = await Promise.all([
          readOwnPayee(viewer.id, tx),
          tx.collaboratorIdentity.findUnique({ where: { userId: viewer.id }, select: { userId: true } }),
          tx.withdrawal.count({ where: { collaboratorId: viewer.id, status: "PENDING" } }),
          tx.placement.findMany({
            where: { collaboratorId: viewer.id },
            select: { startDate: true, milestones: true },
          }),
        ]);
        const wallet = walletView(placements, now);
        const block = withdrawBlock({
          gateOpen: true,
          collaboratorActive: status === "ACTIVE",
          hasPayee: payee !== null,
          requireIdentity: gate.cfg.requireIdentity,
          hasIdentity: identity !== null,
          hasPending: pending > 0,
          availableVnd: wallet.available,
          minVnd,
        });
        if (block === "min")
          throw new ActionError(`Mỗi lần rút từ ${formatCurrency(minVnd)}. Bạn chờ thêm khoản khả dụng nhé.`);
        if (block) throw new ActionError(WITHDRAW_BLOCK_MESSAGES[block]);
        // Người dùng xác nhận một con số cụ thể: số khả dụng đổi giữa chừng thì bắt xem lại
        if (wallet.available !== v.expectedVnd)
          throw new ActionError("Số khả dụng vừa thay đổi. Bạn tải lại trang rồi gửi yêu cầu nhé.");
        const ids = wallet.items.map((i) => i.id);
        const row = await tx.withdrawal.create({
          data: {
            collaboratorId: viewer.id,
            grossVnd: wallet.available,
            taxVnd: withholdingVnd(wallet.available, taxRules),
            itemCount: ids.length,
            payeeHint: payeeHint(payee!),
          },
          select: { id: true },
        });
        // Giữ chỗ có điều kiện: mốc vừa bị chi, huỷ hoặc gom vào yêu cầu khác thì không khớp số và cả giao dịch lùi lại
        const held = await tx.placementMilestone.updateMany({
          where: { id: { in: ids }, withdrawalId: null, paidAt: null, cancelledAt: null },
          data: { withdrawalId: row.id },
        });
        if (held.count !== ids.length)
          throw new ActionError("Số khả dụng vừa thay đổi. Bạn tải lại trang rồi gửi yêu cầu nhé.");
        return { id: row.id, grossVnd: wallet.available, items: ids.length };
      });
    } catch (e) {
      // Chỉ mục duy nhất "một yêu cầu đang chờ mỗi người" ở cơ sở dữ liệu
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
        throw new ActionError(WITHDRAW_BLOCK_MESSAGES.pending);
      throw e;
    }
    await audit({
      actorId: viewer.id,
      action: "withdrawal.request",
      targetType: "withdrawal",
      targetId: created.id,
      meta: { grossVnd: created.grossVnd, items: created.items },
    });
    await notifyStaffOfWithdrawal(viewer.id);
    refresh();
  }, "Đã gửi yêu cầu rút. Bạn theo dõi ở mục Ví.");
}

/** Huỷ yêu cầu rút đang chờ của chính mình: các khoản quay lại "khả dụng". Luôn làm được. */
export async function cancelWithdrawalAction(withdrawalId: string) {
  return runAction(async () => {
    const viewer = await assertUser();
    const id = idSchema.parse(withdrawalId);
    const cancelled = await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      const own = await tx.withdrawal.count({ where: { id, collaboratorId: viewer.id, status: "PENDING" } });
      return own ? cancelPendingWithdrawals(tx, viewer.id) : 0;
    });
    if (!cancelled) throw new ActionError("Yêu cầu này đã được xử lý hoặc không còn.");
    await audit({ actorId: viewer.id, action: "withdrawal.cancel", targetType: "withdrawal", targetId: id });
    refresh();
  }, "Đã huỷ yêu cầu rút. Các khoản quay lại mục khả dụng.");
}

/**
 * Tự rời chương trình cộng tác viên: xoá hồ sơ chương trình, link, lượt giới thiệu, tài khoản nhận tiền và danh tính
 * đã nhập; ghi bản rút đồng ý cho từng loại. Chỉ làm được khi không còn khoản hoa hồng nào chưa chi (kể cả đang chờ),
 * để không ai mất tiền vì bấm nhầm. Khoản đã chi vẫn giữ làm chứng từ. Vai trò tài khoản giữ nguyên, đăng ký lại được.
 */
export async function leaveProgramAction(input: { confirm: boolean }) {
  return runAction(async () => {
    const { viewer } = await assertMember();
    if (z.object({ confirm: z.literal(true) }).safeParse(input).success === false)
      throw new ActionError("Bạn cần xác nhận trước khi rời chương trình.");
    await db.$transaction(async (tx) => {
      await lockUser(tx, viewer.id);
      const owed = await countOwedMilestones(viewer.id, tx);
      if (owed)
        throw new ActionError(
          `Bạn còn ${owed} khoản hoa hồng chưa nhận. Bạn rút hết (hoặc chờ các khoản đang chờ) rồi mới rời chương trình nhé.`,
        );
      await removePayee(tx, viewer.id, "web");
      // Tiêu chí theo dõi việc đi theo hồ sơ chương trình: xoá trước để ghi được bản rút đồng ý nhận email
      await dropJobAlert(tx, viewer.id, "web", await requestMeta());
      const withdrawn: Array<"COLLABORATOR_PROGRAM" | "COLLABORATOR_ID"> = [];
      if ((await tx.collaboratorIdentity.deleteMany({ where: { userId: viewer.id } })).count)
        withdrawn.push("COLLABORATOR_ID");
      if ((await tx.collaborator.deleteMany({ where: { userId: viewer.id } })).count)
        withdrawn.push("COLLABORATOR_PROGRAM");
      if (withdrawn.length)
        await tx.consentRecord.createMany({
          data: withdrawn.map((type) => ({
            userId: viewer.id,
            subjectRef: subjectRef(viewer.id),
            type,
            granted: false,
            refId: type === "COLLABORATOR_ID" ? "collaborator" : "program",
            channel: "web",
          })),
        });
    });
    // Hồ sơ tuyển hộ đang chờ duyệt của người này không còn người giới thiệu: chuyển cho nhà tuyển dụng
    await releaseOrphanedApplications();
    await audit({ actorId: viewer.id, action: "collaborator.leave", targetType: "user", targetId: viewer.id });
    refresh();
    revalidatePath(WALLET);
  }, "Bạn đã rời chương trình cộng tác viên.");
}
