import "server-only";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import type { WithdrawalState } from "@/lib/payout";
import { getSetting } from "@/server/settings";

/**
 * Hàng chờ rút tiền ở Admin › Cộng tác viên › Rút tiền. Trang KHÔNG nhận tài khoản ngân hàng: chỉ có gợi ý "ngân hàng +
 * bốn số cuối" đã lưu cùng yêu cầu và các cờ; số đầy đủ chỉ ra qua `revealPayeeAction` (2FA + nhật ký).
 */

export type AdminWithdrawal = {
  id: string;
  status: WithdrawalState;
  /** Tên hiển thị trong chương trình; người đã xoá tài khoản → null */
  name: string | null;
  userId: string | null;
  grossVnd: number;
  taxVnd: number;
  netVnd: number;
  itemCount: number;
  payeeHint: string | null;
  requestedAt: Date;
  decidedAt: Date | null;
  bankRef: string | null;
  rejectReason: string | null;
  /** Còn tài khoản nhận tiền để chuyển */
  hasPayee: boolean;
  identity: "VERIFIED" | "SUBMITTED" | null;
  /** Tài khoản người dùng và hồ sơ cộng tác viên đều đang hoạt động */
  active: boolean;
};

const select = {
  id: true,
  status: true,
  collaboratorId: true,
  grossVnd: true,
  taxVnd: true,
  itemCount: true,
  payeeHint: true,
  requestedAt: true,
  decidedAt: true,
  bankRef: true,
  rejectReason: true,
  collaborator: {
    select: {
      status: true,
      collaborator: { select: { status: true, displayNameEnc: true } },
      collaboratorIdentity: { select: { status: true } },
      collaboratorPayee: { select: { userId: true } },
    },
  },
} as const;

export async function loadWithdrawalQueue(canPay = false) {
  const [cfg, pending, recent, pendingCount] = await Promise.all([
    getSetting("payout"),
    db.withdrawal.findMany({ where: { status: "PENDING" }, orderBy: { requestedAt: "asc" }, take: 200, select }),
    db.withdrawal.findMany({
      where: { status: { not: "PENDING" } },
      orderBy: { decidedAt: "desc" },
      take: 50,
      select,
    }),
    db.withdrawal.count({ where: { status: "PENDING" } }),
  ]);
  const view = (w: (typeof pending)[number]): AdminWithdrawal => {
    const user = w.collaborator;
    return {
      id: w.id,
      status: w.status,
      name: decryptOptional(user?.collaborator?.displayNameEnc) ?? null,
      userId: w.collaboratorId,
      grossVnd: w.grossVnd,
      taxVnd: w.taxVnd,
      netVnd: w.grossVnd - w.taxVnd,
      itemCount: w.itemCount,
      // Gợi ý "ngân hàng + bốn số cuối" chỉ dành cho người có quyền chi (câu đồng ý nói chỉ người chi xem được)
      payeeHint: canPay ? w.payeeHint : null,
      requestedAt: w.requestedAt,
      decidedAt: w.decidedAt,
      bankRef: w.bankRef,
      rejectReason: w.rejectReason,
      hasPayee: Boolean(user?.collaboratorPayee),
      identity: user?.collaboratorIdentity?.status ?? null,
      active: user?.status === "ACTIVE" && user.collaborator?.status === "ACTIVE",
    };
  };
  return {
    enabled: cfg.enabled,
    requireIdentity: cfg.requireIdentity,
    pending: pending.map(view),
    recent: recent.map(view),
    pendingCount,
    pendingNetVnd: pending.reduce((sum, w) => sum + w.grossVnd - w.taxVnd, 0),
  };
}

export type WithdrawalQueue = Awaited<ReturnType<typeof loadWithdrawalQueue>>;

/** Số yêu cầu rút đang chờ (huy hiệu trên tab). */
export const countPendingWithdrawals = () => db.withdrawal.count({ where: { status: "PENDING" } });
