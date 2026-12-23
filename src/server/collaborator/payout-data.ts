import "server-only";
import { withholdingVnd } from "@/lib/collaborator";
import { db } from "@/lib/db";
import {
  WITHDRAW_BLOCK_MESSAGES,
  maskAccountNumber,
  nextPayoutDate,
  parseBanks,
  parsePayoutDays,
  payeeConsentText,
  payoutDaysLabel,
  walletView,
  withdrawBlock,
  type WithdrawBlock,
  type WithdrawalState,
} from "@/lib/payout";
import { formatCurrency } from "@/lib/format";
import { loadIdentityGate } from "@/server/identity/gate";
import { hashContent } from "@/server/legal";
import { getSetting } from "@/server/settings";
import { countOwedMilestones, readOwnPayee } from "./payout-core";
import { PAYOUT_CLOSED_MESSAGES, loadPayoutGate } from "./payout-gate";

/**
 * Dữ liệu cho trang Ví hoa hồng của chính người xem. Số tài khoản chỉ ra khỏi máy chủ ở dạng bốn số cuối: muốn đổi thì
 * nhập lại cả số. Điều kiện rút dùng đúng hàm `withdrawBlock` mà action dùng nên trang và máy chủ không lệch nhau.
 */

export type WalletWithdrawal = {
  id: string;
  status: WithdrawalState;
  grossVnd: number;
  taxVnd: number;
  netVnd: number;
  itemCount: number;
  payeeHint: string | null;
  requestedAt: Date;
  decidedAt: Date | null;
  rejectReason: string | null;
};

export async function loadWalletPage(userId: string, now = new Date()) {
  const [gate, taxRules, member, payee, identity, placements, withdrawals, owed, identityGate] = await Promise.all([
    loadPayoutGate(),
    getSetting("collaborator"),
    db.collaborator.findUnique({ where: { userId }, select: { status: true } }),
    readOwnPayee(userId),
    db.collaboratorIdentity.findUnique({ where: { userId }, select: { status: true } }),
    db.placement.findMany({ where: { collaboratorId: userId }, select: { startDate: true, milestones: true } }),
    db.withdrawal.findMany({
      where: { collaboratorId: userId },
      orderBy: { requestedAt: "desc" },
      take: 30,
      select: {
        id: true,
        status: true,
        grossVnd: true,
        taxVnd: true,
        itemCount: true,
        payeeHint: true,
        requestedAt: true,
        decidedAt: true,
        rejectReason: true,
      },
    }),
    countOwedMilestones(userId),
    loadIdentityGate("collaborator"),
  ]);
  const wallet = walletView(placements, now);
  const rows: WalletWithdrawal[] = withdrawals.map((w) => ({ ...w, netVnd: w.grossVnd - w.taxVnd }));
  const pending = rows.find((w) => w.status === "PENDING") ?? null;
  const minVnd = gate.cfg.minThousand * 1000;
  const block: WithdrawBlock | null = withdrawBlock({
    gateOpen: gate.open,
    collaboratorActive: member?.status === "ACTIVE",
    hasPayee: payee !== null,
    requireIdentity: gate.cfg.requireIdentity,
    hasIdentity: identity !== null,
    hasPending: pending !== null,
    availableVnd: wallet.available,
    minVnd,
  });
  const taxVnd = withholdingVnd(wallet.available, taxRules);
  const days = parsePayoutDays(gate.cfg.payoutDays);
  const consentText = gate.open ? payeeConsentText(gate.company) : null;
  return {
    status: member?.status ?? null,
    open: gate.open,
    closedMessage: gate.open ? null : PAYOUT_CLOSED_MESSAGES[gate.reason],
    totals: {
      waiting: wallet.waiting,
      available: wallet.available,
      requested: wallet.requested,
      paid: wallet.paid,
      taxPaid: wallet.taxPaid,
    },
    withdraw: {
      block,
      message:
        block === "min"
          ? `Mỗi lần rút từ ${formatCurrency(minVnd)}. Số khả dụng của bạn chưa đạt mức này.`
          : block
            ? WITHDRAW_BLOCK_MESSAGES[block]
            : null,
      grossVnd: wallet.available,
      taxVnd,
      netVnd: wallet.available - taxVnd,
      items: wallet.items.length,
      minVnd,
    },
    tax: { ratePct: taxRules.taxRatePct, thresholdVnd: taxRules.taxThresholdMillion * 1_000_000 },
    payout: { nextDate: nextPayoutDate(now, days), label: payoutDaysLabel(days) },
    payee: payee
      ? { bank: payee.bank, holder: payee.holder, number: maskAccountNumber(payee.number), savedAt: payee.savedAt }
      : null,
    payeeForm: consentText
      ? { banks: parseBanks(gate.cfg.banks), consentText, consentHash: hashContent(consentText) }
      : null,
    identity: {
      required: gate.cfg.requireIdentity,
      status: identity?.status ?? null,
      /** Bước nhập CCCD đang mở cho cộng tác viên hay chưa (công tắc riêng ở Admin › Cài đặt › Xác minh danh tính) */
      open: identityGate.open,
    },
    pending,
    history: rows.filter((w) => w.status !== "PENDING"),
    /** Số khoản hoa hồng chưa nhận: còn thì chưa rời chương trình được */
    owed,
  };
}

export type WalletPage = Awaited<ReturnType<typeof loadWalletPage>>;
