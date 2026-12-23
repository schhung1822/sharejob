"use server";

import { revalidatePath } from "next/cache";
import { ActionError, runAction } from "@/lib/action";
import { payoutState, withholdingVnd } from "@/lib/collaborator";
import { db } from "@/lib/db";
import {
  payWithdrawalSchema,
  payoutBatchCsv,
  rejectWithdrawalSchema,
  revealPayeeSchema,
  splitTax,
  transferMemo,
  type PayoutBatchRow,
} from "@/lib/payout";
import { audit } from "@/server/audit";
import { assertAdmin, assertReauth } from "@/server/auth/session";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";
import { notifyCollaborator } from "./notify";
import { revealPayees } from "./payout-reveal";

/**
 * Xử lý yêu cầu rút tiền ở Admin › Cộng tác viên › Rút tiền. Mọi hàm cần quyền `referrals.payout` (thao tác nhạy cảm);
 * xem tài khoản, ghi đã chuyển và xuất danh sách chi còn cần mã 2FA. Website không chuyển tiền: người chi chuyển khoản ở
 * ngân hàng rồi ghi nhận tại đây. Nhật ký kiểm toán không có tài khoản ngân hàng hay tên người.
 */

const PATH = "/admin/cong-tac-vien";
const refresh = () => {
  revalidatePath(PATH);
  revalidatePath("/app/cong-tac-vien", "layout");
};

/** Xem tài khoản nhận tiền của người gửi một yêu cầu đang chờ, để chuyển khoản. */
export async function revealPayeeAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.payout");
    const v = revealPayeeSchema.parse(input);
    await assertReauth(admin.id, v.code);
    const row = await db.withdrawal.findUnique({
      where: { id: v.withdrawalId },
      select: {
        status: true,
        grossVnd: true,
        taxVnd: true,
        collaborator: { select: { id: true, status: true, collaboratorPayee: { select: { accountEnc: true } } } },
      },
    });
    if (!row || row.status !== "PENDING") throw new ActionError("Yêu cầu này đã được xử lý hoặc không còn.");
    const user = row.collaborator;
    if (!user || user.status !== "ACTIVE" || !user.collaboratorPayee)
      throw new ActionError("Người này không còn tài khoản nhận tiền. Bạn chọn Không chi để họ gửi lại yêu cầu.");
    const accounts = await revealPayees({
      actorId: admin.id,
      action: "collaborator.payee.view",
      rows: [{ userId: user.id, accountEnc: user.collaboratorPayee.accountEnc }],
    });
    const account = accounts.get(user.id);
    if (!account) throw new ActionError("Không đọc được tài khoản nhận tiền. Bạn chọn Không chi để họ nhập lại.");
    return { ...account, netVnd: row.grossVnd - row.taxVnd, memo: transferMemo(v.withdrawalId) };
  });
}

/** Ghi nhận ĐÃ CHUYỂN KHOẢN cho một yêu cầu rút. Kiểm tra lại mọi điều kiện tại lúc ghi. */
export async function payWithdrawalAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.payout");
    const v = payWithdrawalSchema.parse(input);
    await assertReauth(admin.id, v.code);
    const cfg = await getSetting("payout");
    const now = new Date();
    const row = await db.withdrawal.findUnique({
      where: { id: v.withdrawalId },
      select: {
        status: true,
        grossVnd: true,
        taxVnd: true,
        collaboratorId: true,
        collaborator: {
          select: {
            status: true,
            collaborator: { select: { status: true } },
            collaboratorIdentity: { select: { status: true } },
            collaboratorPayee: { select: { userId: true } },
          },
        },
        milestones: {
          orderBy: [{ placementId: "asc" }, { seq: "asc" }],
          include: { placement: { select: { startDate: true, milestones: true } } },
        },
      },
    });
    if (!row || row.status !== "PENDING") throw new ActionError("Yêu cầu này đã được xử lý hoặc không còn.");
    const user = row.collaborator;
    if (!row.collaboratorId || user?.status !== "ACTIVE")
      throw new ActionError("Tài khoản của người này không còn hoạt động. Bạn chọn Không chi.");
    if (user.collaborator?.status !== "ACTIVE")
      throw new ActionError("Cộng tác viên này đang tạm khoá hoặc chưa được duyệt nên chưa chi được.");
    if (!user.collaboratorPayee)
      throw new ActionError("Người này đã xoá tài khoản nhận tiền. Bạn chọn Không chi để họ gửi lại yêu cầu.");
    if (cfg.requireIdentity && user.collaboratorIdentity?.status !== "VERIFIED")
      throw new ActionError(
        "Danh tính của người này chưa được Chủ sở hữu đối chiếu. Đối chiếu ở Ứng viên, mục Xác minh danh tính, rồi quay lại.",
      );
    // Từng mốc phải còn đủ điều kiện: người được giới thiệu nghỉ việc sau lúc gửi yêu cầu thì mốc đã bị huỷ
    const stale = row.milestones.some(
      (m) => payoutState(m, m.placement.milestones, m.placement.startDate, now).state !== "available",
    );
    const gross = row.milestones.reduce((sum, m) => sum + m.payoutVnd, 0);
    if (stale || !row.milestones.length || gross !== row.grossVnd)
      throw new ActionError(
        "Yêu cầu có khoản không còn đủ điều kiện chi. Bạn chọn Không chi (lý do: cần kiểm tra lại) để họ gửi lại yêu cầu.",
      );
    if (withholdingVnd(row.grossVnd, await getSetting("collaborator")) !== row.taxVnd)
      throw new ActionError(
        "Mức khấu trừ thuế đã đổi từ lúc người này gửi yêu cầu. Bạn chọn Không chi (lý do: cần kiểm tra lại) để họ gửi lại với số mới.",
      );
    const taxes = splitTax(
      row.taxVnd,
      row.milestones.map((m) => m.payoutVnd),
    );
    await db.$transaction(async (tx) => {
      const done = await tx.withdrawal.updateMany({
        where: { id: v.withdrawalId, status: "PENDING" },
        data: { status: "PAID", decidedAt: now, decidedById: admin.id, bankRef: v.bankRef || null },
      });
      if (!done.count) throw new ActionError("Yêu cầu vừa được người khác xử lý. Bạn tải lại trang nhé.");
      for (const [i, m] of row.milestones.entries()) {
        const paid = await tx.placementMilestone.updateMany({
          where: { id: m.id, withdrawalId: v.withdrawalId, paidAt: null, cancelledAt: null },
          data: { paidAt: now, paidById: admin.id, taxVnd: taxes[i] ?? 0 },
        });
        if (!paid.count) throw new ActionError("Một khoản trong yêu cầu vừa thay đổi. Bạn tải lại trang nhé.");
      }
    });
    await audit({
      actorId: admin.id,
      action: "withdrawal.pay",
      targetType: "withdrawal",
      targetId: v.withdrawalId,
      meta: { grossVnd: row.grossVnd, taxVnd: row.taxVnd, items: row.milestones.length },
    });
    await notifyCollaborator(row.collaboratorId, { kind: "withdrawal_paid" });
    refresh();
  }, "Đã ghi nhận chuyển khoản.");
}

/** Không chi một yêu cầu: các khoản quay lại "khả dụng" để cộng tác viên xử lý rồi gửi lại. */
export async function rejectWithdrawalAction(input: unknown) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.payout");
    const v = rejectWithdrawalSchema.parse(input);
    const now = new Date();
    const userId = await db.$transaction(async (tx) => {
      const row = await tx.withdrawal.findUnique({
        where: { id: v.withdrawalId },
        select: { status: true, collaboratorId: true },
      });
      const done = await tx.withdrawal.updateMany({
        where: { id: v.withdrawalId, status: "PENDING" },
        data: { status: "REJECTED", decidedAt: now, decidedById: admin.id, rejectReason: v.reason },
      });
      if (!row || !done.count) throw new ActionError("Yêu cầu này đã được xử lý hoặc không còn.");
      await tx.placementMilestone.updateMany({
        where: { withdrawalId: v.withdrawalId, paidAt: null },
        data: { withdrawalId: null },
      });
      return row.collaboratorId;
    });
    await audit({
      actorId: admin.id,
      action: "withdrawal.reject",
      targetType: "withdrawal",
      targetId: v.withdrawalId,
      meta: { reason: v.reason },
    });
    if (userId) await notifyCollaborator(userId, { kind: "withdrawal_rejected", reason: v.reason });
    refresh();
  }, "Đã ghi nhận không chi. Cộng tác viên được báo qua email.");
}

/**
 * Xuất danh sách chi (CSV) của mọi yêu cầu đang chờ để chuyển khoản theo lô. Tệp chứa số tài khoản nên cần mã 2FA,
 * giới hạn số lần mỗi ngày và ghi nhật ký cho từng người có trong tệp trước khi giải mã.
 */
export async function exportPayoutBatchAction(input: { code: string }) {
  return runAction(async () => {
    const admin = await assertAdmin("referrals.payout");
    const code = revealPayeeSchema.shape.code.parse(input?.code);
    await assertReauth(admin.id, code);
    const quota = await hitRateLimit(`payout-export:${admin.id}`, "day", 10);
    if (!quota.ok) throw new ActionError("Bạn đã xuất danh sách chi quá nhiều lần hôm nay.");
    const rows = await db.withdrawal.findMany({
      where: { status: "PENDING", collaborator: { status: "ACTIVE", collaboratorPayee: { isNot: null } } },
      orderBy: { requestedAt: "asc" },
      take: 500,
      select: {
        id: true,
        grossVnd: true,
        taxVnd: true,
        collaborator: { select: { id: true, collaboratorPayee: { select: { accountEnc: true } } } },
      },
    });
    if (!rows.length) throw new ActionError("Không có yêu cầu nào đang chờ có tài khoản nhận tiền.");
    const accounts = await revealPayees({
      actorId: admin.id,
      action: "withdrawal.export",
      rows: rows.map((r) => ({
        userId: r.collaborator!.id,
        accountEnc: r.collaborator!.collaboratorPayee!.accountEnc,
      })),
    });
    const batch: PayoutBatchRow[] = rows.flatMap((r) => {
      const account = accounts.get(r.collaborator!.id);
      return account ? [{ withdrawalId: r.id, ...account, netVnd: r.grossVnd - r.taxVnd }] : [];
    });
    return { csv: payoutBatchCsv(batch), count: batch.length };
  });
}
