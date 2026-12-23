import { Wallet01Icon } from "@hugeicons/core-free-icons";
import { EmptyState } from "@/components/page";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { WITHDRAWAL_STATUS_LABELS, rejectReasonLabel, type WithdrawalState } from "@/lib/payout";
import type { AdminWithdrawal, WithdrawalQueue } from "@/server/collaborator/payout-admin-data";
import { ToneBadge, type Tone } from "../_components/ui";
import {
  ExportPayoutBatchButton,
  PayWithdrawalButton,
  RejectWithdrawalButton,
  RevealPayeeButton,
} from "./payout-controls";

const WITHDRAWAL_TONE: Record<WithdrawalState, Tone> = {
  PENDING: "warning",
  PAID: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

const LIST = "overflow-hidden rounded-2xl border bg-card";
const ROW = "flex flex-wrap items-center gap-3 border-b px-4 py-3.5 last:border-b-0 sm:px-5";

function WithdrawalRow({
  w,
  canPay,
  requireIdentity,
}: {
  w: AdminWithdrawal;
  canPay: boolean;
  requireIdentity: boolean;
}) {
  const name = w.name ?? (w.userId ? "Cộng tác viên" : "Tài khoản đã xoá");
  const pending = w.status === "PENDING";
  // Các điều kiện máy chủ sẽ kiểm tra lại khi bấm "Đã chuyển": báo trước để người chi không phải thử mới biết
  const blockers = pending
    ? [
        w.active ? "" : "Tài khoản tạm khoá hoặc không còn hoạt động",
        w.hasPayee ? "" : "Không còn tài khoản nhận tiền",
        requireIdentity && w.identity !== "VERIFIED"
          ? w.identity === "SUBMITTED"
            ? "Danh tính chưa được đối chiếu"
            : "Chưa nhập danh tính"
          : "",
      ].filter(Boolean)
    : [];
  return (
    <li className={ROW}>
      <div className="flex min-w-0 flex-1 basis-64 flex-col gap-0.5">
        <p className="font-semibold break-words">
          {name} · <span className="font-mono tabular">{formatCurrency(w.netVnd)}</span>
        </p>
        <p className="text-sm text-muted-foreground wrap-anywhere">
          Trước thuế {formatCurrency(w.grossVnd)}
          {w.taxVnd ? ` · thuế ${formatCurrency(w.taxVnd)}` : ""} · {formatNumber(w.itemCount)} khoản
          {w.payeeHint ? ` · ${w.payeeHint}` : ""}
        </p>
        <p className="text-xs text-muted-foreground wrap-anywhere">
          Gửi {formatDateTime(w.requestedAt)}
          {w.decidedAt ? ` · xử lý ${formatDate(w.decidedAt)}` : ""}
          {w.bankRef ? ` · mã giao dịch ${w.bankRef}` : ""}
          {w.status === "REJECTED" && rejectReasonLabel(w.rejectReason)
            ? ` · ${rejectReasonLabel(w.rejectReason)}`
            : ""}
        </p>
        {blockers.length ? (
          <p className="text-xs text-warning-foreground">Chưa chi được: {blockers.join(" · ")}.</p>
        ) : null}
      </div>
      <ToneBadge tone={WITHDRAWAL_TONE[w.status]}>{WITHDRAWAL_STATUS_LABELS[w.status]}</ToneBadge>
      {pending && canPay ? (
        <div className="flex flex-wrap items-center gap-2">
          {w.hasPayee && w.active ? <RevealPayeeButton withdrawalId={w.id} name={name} /> : null}
          <PayWithdrawalButton
            withdrawalId={w.id}
            name={name}
            netVnd={w.netVnd}
            taxVnd={w.taxVnd}
            disabled={blockers.length > 0}
          />
          <RejectWithdrawalButton withdrawalId={w.id} name={name} />
        </div>
      ) : null}
    </li>
  );
}

/**
 * Tab "Rút tiền" của Admin › Cộng tác viên. Chỉ nhận dữ liệu đã rút gọn (không có số tài khoản): số tài khoản chỉ về
 * trình duyệt qua `revealPayeeAction` sau khi nhập mã 2FA.
 */
export function WithdrawalsView({ data, canPay }: { data: WithdrawalQueue; canPay: boolean }) {
  return (
    <>
      {data.enabled ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Rút tiền đang tắt: cộng tác viên chưa gửi được yêu cầu mới. Bật ở Cài đặt, mục Ví và rút tiền, sau khi đã công
          bố Điều khoản và Chính sách bảo mật bản mới.
        </p>
      )}
      <section aria-labelledby="withdraw-pending" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 id="withdraw-pending" className="text-base font-semibold">
              Chờ chuyển khoản · {formatNumber(data.pendingCount)}
            </h2>
            <p className="text-sm text-muted-foreground">
              {data.pendingCount
                ? `Tổng số cần chuyển ${formatCurrency(data.pendingNetVnd)}. Website không chuyển tiền: bạn chuyển khoản ở ngân hàng rồi bấm Đã chuyển.`
                : "Website không chuyển tiền: bạn chuyển khoản ở ngân hàng rồi ghi nhận tại đây."}
            </p>
          </div>
          {canPay ? <ExportPayoutBatchButton count={data.pendingCount} /> : null}
        </div>
        {data.pending.length ? (
          <ul className={LIST}>
            {data.pending.map((w) => (
              <WithdrawalRow key={w.id} w={w} canPay={canPay} requireIdentity={data.requireIdentity} />
            ))}
          </ul>
        ) : (
          <section className="rounded-2xl border bg-card">
            <EmptyState
              icon={Wallet01Icon}
              title="Không có yêu cầu rút nào đang chờ"
              description="Cộng tác viên gửi yêu cầu ở mục Ví hoa hồng khi có khoản khả dụng."
            />
          </section>
        )}
        {canPay ? null : (
          <p className="px-1 text-sm text-muted-foreground">
            Bạn chỉ có quyền xem. Xem tài khoản nhận tiền và ghi nhận chuyển khoản cần quyền chi hoa hồng.
          </p>
        )}
      </section>
      {data.recent.length ? (
        <section aria-labelledby="withdraw-recent" className="flex flex-col gap-3">
          <h2 id="withdraw-recent" className="px-1 text-base font-semibold">
            Đã xử lý gần đây
          </h2>
          <ul className={LIST}>
            {data.recent.map((w) => (
              <WithdrawalRow key={w.id} w={w} canPay={false} requireIdentity={data.requireIdentity} />
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
