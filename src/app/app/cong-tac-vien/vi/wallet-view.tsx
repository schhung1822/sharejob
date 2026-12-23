import Link from "next/link";
import { CheckmarkCircle02Icon, CircleIcon, Wallet01Icon } from "@hugeicons/core-free-icons";
import { ToneBadge, type Tone } from "@/app/admin/_components/ui";
import { Icon } from "@/components/icon";
import { EmptyState, KpiCard, KpiGrid, PageHeader, Panel } from "@/components/page";
import { formatCurrency, formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { WITHDRAWAL_STATUS_LABELS, rejectReasonLabel, type WithdrawalState } from "@/lib/payout";
import { cn } from "@/lib/utils";
import type { WalletPage } from "@/server/collaborator/payout-data";
import {
  CancelWithdrawalButton,
  DeletePayeeButton,
  LeaveProgramButton,
  PayeeForm,
  WithdrawButton,
} from "./wallet-client";

const STATUS_TONES: Record<WithdrawalState, Tone> = {
  PENDING: "warning",
  PAID: "success",
  REJECTED: "danger",
  CANCELLED: "neutral",
};

function Step({ done, children }: { done: boolean; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-sm">
      <Icon
        icon={done ? CheckmarkCircle02Icon : CircleIcon}
        size={18}
        className={cn("mt-0.5 shrink-0", done ? "text-success-foreground" : "text-muted-foreground")}
      />
      <span className="min-w-0">
        <span className="sr-only">{done ? "Đã xong: " : "Chưa xong: "}</span>
        {children}
      </span>
    </li>
  );
}

function Row({ label, children, strong }: { label: string; children: React.ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3", strong && "border-t pt-2 font-semibold")}>
      <dt className={strong ? undefined : "text-muted-foreground"}>{label}</dt>
      <dd className="min-w-0 text-right font-mono wrap-anywhere tabular">{children}</dd>
    </div>
  );
}

const link = "font-medium text-primary underline underline-offset-4";

/**
 * Ví hoa hồng của cộng tác viên: số dư theo trạng thái, yêu cầu rút, tài khoản nhận tiền, lịch sử. Website không chuyển
 * tiền: cộng tác viên gửi yêu cầu, sharejob.vn chuyển khoản ở ngân hàng rồi ghi nhận. Số tài khoản chỉ hiện bốn số cuối.
 */
export function WalletView({ data }: { data: WalletPage }) {
  const { totals, withdraw, payee, pending, identity } = data;
  const payoutNote = `sharejob.vn chuyển khoản ${data.payout.label}${
    data.payout.nextDate ? `, kỳ kế tiếp là ${formatDate(data.payout.nextDate)}` : ""
  }. Tiền về tài khoản tuỳ ngân hàng.`;
  const account = payee ? `${payee.bank} ${payee.number}` : null;

  return (
    <>
      <PageHeader
        title="Ví hoa hồng"
        description="Số dư, tài khoản nhận tiền và các lần rút của bạn."
        action={
          <WithdrawButton
            grossVnd={withdraw.grossVnd}
            taxVnd={withdraw.taxVnd}
            netVnd={withdraw.netVnd}
            account={account}
            payoutNote={payoutNote}
            disabled={withdraw.block !== null}
          />
        }
      />
      {data.closedMessage ? (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          {data.closedMessage}
        </p>
      ) : null}
      <KpiGrid>
        <KpiCard
          label="Đang chờ"
          value={formatCurrency(totals.waiting)}
          hint="Chưa tới mốc hoặc chờ phí"
          tone="warning"
        />
        <KpiCard label="Khả dụng" value={formatCurrency(totals.available)} hint="Đã đủ điều kiện chi" tone="success" />
        <KpiCard label="Đang rút" value={formatCurrency(totals.requested)} hint="Chờ chuyển khoản" />
        <KpiCard
          label="Đã nhận"
          value={formatCurrency(totals.paid - totals.taxPaid)}
          hint={totals.taxPaid ? `Đã khấu trừ thuế ${formatCurrency(totals.taxPaid)}` : "Sau thuế"}
        />
      </KpiGrid>

      {pending ? (
        <Panel
          title="Yêu cầu rút đang chờ"
          description={payoutNote}
          actions={<ToneBadge tone="warning">{WITHDRAWAL_STATUS_LABELS.PENDING}</ToneBadge>}
        >
          <div className="flex flex-col gap-4">
            <dl className="flex max-w-md flex-col gap-2 text-sm">
              <Row label="Số rút">{formatCurrency(pending.grossVnd)}</Row>
              <Row label="Thuế thu nhập cá nhân khấu trừ">
                <span className="whitespace-nowrap">
                  {pending.taxVnd ? `- ${formatCurrency(pending.taxVnd)}` : formatCurrency(0)}
                </span>
              </Row>
              <Row label="Thực nhận" strong>
                {formatCurrency(pending.netVnd)}
              </Row>
              <Row label="Chuyển vào">
                <span className="font-sans">{pending.payeeHint ?? "-"}</span>
              </Row>
              <Row label="Gửi lúc">
                <span className="font-sans">{formatDateTime(pending.requestedAt)}</span>
              </Row>
            </dl>
            <div>
              <CancelWithdrawalButton id={pending.id} />
            </div>
          </div>
        </Panel>
      ) : (
        <Panel title="Rút tiền" description="Mỗi lần rút là toàn bộ số đang khả dụng.">
          <div className="grid gap-5 lg:grid-cols-2">
            <dl className="flex flex-col gap-2 text-sm">
              <Row label="Khả dụng">{formatCurrency(withdraw.grossVnd)}</Row>
              <Row label="Thuế thu nhập cá nhân khấu trừ">
                <span className="whitespace-nowrap">
                  {withdraw.taxVnd ? `- ${formatCurrency(withdraw.taxVnd)}` : formatCurrency(0)}
                </span>
              </Row>
              <Row label="Thực nhận nếu rút bây giờ" strong>
                {formatCurrency(withdraw.netVnd)}
              </Row>
              {withdraw.message && withdraw.block !== "closed" ? (
                <p role="status" className="mt-1 rounded-xl bg-muted/60 px-3 py-2.5 font-sans text-sm">
                  {withdraw.message}
                </p>
              ) : null}
            </dl>
            <ul className="flex flex-col gap-2.5">
              <Step done={data.status === "ACTIVE"}>
                {data.status === "ACTIVE"
                  ? "Tài khoản cộng tác viên đang hoạt động"
                  : data.status === "PENDING"
                    ? "Tài khoản cộng tác viên đang chờ duyệt"
                    : "Tài khoản cộng tác viên đang tạm khoá"}
              </Step>
              <Step done={payee !== null}>
                {payee ? (
                  "Đã có tài khoản nhận tiền"
                ) : (
                  <>
                    Thêm{" "}
                    <a href="#tai-khoan-nhan-tien" className={link}>
                      tài khoản nhận tiền
                    </a>
                  </>
                )}
              </Step>
              {identity.required ? (
                <Step done={identity.status !== null}>
                  {identity.status === "VERIFIED" ? (
                    "Danh tính đã được đối chiếu"
                  ) : identity.status === "SUBMITTED" ? (
                    "Đã nhập họ tên và số CCCD. sharejob.vn đối chiếu trước khi chuyển khoản lần đầu."
                  ) : identity.open ? (
                    <>
                      Nhập họ tên và số CCCD ở mục{" "}
                      <Link href="/app/cong-tac-vien/danh-tinh" className={link}>
                        Xác minh danh tính
                      </Link>{" "}
                      trước lần rút đầu tiên
                    </>
                  ) : (
                    "Cần xác minh danh tính trước lần rút đầu tiên. Bước này chưa mở, sharejob.vn sẽ báo khi mở."
                  )}
                </Step>
              ) : null}
              <Step done={withdraw.grossVnd > 0 && withdraw.grossVnd >= withdraw.minVnd}>
                {withdraw.minVnd > 0 ? `Số khả dụng từ ${formatCurrency(withdraw.minVnd)}` : "Có khoản khả dụng để rút"}
              </Step>
            </ul>
          </div>
        </Panel>
      )}

      <div id="tai-khoan-nhan-tien" className="scroll-mt-24">
        <Panel
          title="Tài khoản nhận tiền"
          description="Tài khoản ngân hàng của chính bạn. Lưu mã hoá, chỉ người được phân quyền chi hoa hồng xem được khi chuyển khoản và mỗi lần xem đều được ghi nhật ký."
        >
          <div className="flex flex-col gap-5">
            {payee ? (
              <div className="flex flex-col gap-4">
                <dl className="grid gap-x-4 gap-y-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <dt className="text-xs text-muted-foreground">Ngân hàng</dt>
                    <dd className="break-words">{payee.bank}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Số tài khoản</dt>
                    <dd className="font-mono">
                      <span aria-hidden="true">{payee.number}</span>
                      <span className="sr-only">Đã ẩn, bốn số cuối là {payee.number.slice(-4)}</span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Tên chủ tài khoản</dt>
                    <dd className="break-words">{payee.holder}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Lưu lúc</dt>
                    <dd>{formatDateTime(payee.savedAt)}</dd>
                  </div>
                </dl>
                <div>
                  <DeletePayeeButton hasPending={pending !== null} />
                </div>
              </div>
            ) : null}
            {data.payeeForm ? (
              <div className={cn("flex flex-col gap-3", payee && "border-t pt-5")}>
                {payee ? <h3 className="text-sm font-semibold">Đổi tài khoản</h3> : null}
                <PayeeForm {...data.payeeForm} replacing={payee !== null} locked={pending !== null} />
              </div>
            ) : payee ? null : (
              <p className="text-sm text-muted-foreground">
                Khi chức năng rút tiền mở, bạn thêm tài khoản nhận tiền tại đây.
              </p>
            )}
          </div>
        </Panel>
      </div>

      <Panel title="Lịch sử rút tiền" bodyClassName={data.history.length ? undefined : "p-0"}>
        {data.history.length ? (
          <ul className="flex flex-col gap-2">
            {data.history.map((w) => (
              <li
                key={w.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-3 py-2.5 text-sm"
              >
                <span className="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
                  <span className="font-medium">
                    <span className="font-mono tabular">
                      {formatCurrency(w.status === "PAID" ? w.netVnd : w.grossVnd)}
                    </span>
                    {w.status === "PAID" && w.taxVnd ? (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · đã khấu trừ thuế {formatCurrency(w.taxVnd)}
                      </span>
                    ) : null}
                  </span>
                  <span className="text-xs text-muted-foreground wrap-anywhere">
                    Gửi {formatDate(w.requestedAt)}
                    {w.decidedAt
                      ? ` · ${w.status === "PAID" ? "chuyển" : w.status === "REJECTED" ? "trả lời" : "huỷ"} ${formatDate(w.decidedAt)}`
                      : ""}
                    {w.payeeHint ? ` · ${w.payeeHint}` : ""}
                    {` · ${formatNumber(w.itemCount)} khoản`}
                  </span>
                  {w.status === "REJECTED" && rejectReasonLabel(w.rejectReason) ? (
                    <span className="text-xs">Lý do: {rejectReasonLabel(w.rejectReason)}.</span>
                  ) : null}
                </span>
                <ToneBadge tone={STATUS_TONES[w.status]}>{WITHDRAWAL_STATUS_LABELS[w.status]}</ToneBadge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={Wallet01Icon}
            title="Chưa có lần rút nào"
            description="Khi có khoản khả dụng, bạn bấm Rút tiền ở đầu trang. Chi tiết từng khoản nằm ở mục Hoa hồng."
            action={
              <Link href="/app/cong-tac-vien/hoa-hong" className={link}>
                Xem hoa hồng theo từng mốc
              </Link>
            }
          />
        )}
      </Panel>

      <p className="px-1 text-sm text-muted-foreground">
        {data.tax.ratePct > 0
          ? `Một lần rút từ ${formatCurrency(data.tax.thresholdVnd)} được khấu trừ ${formatNumber(data.tax.ratePct, 1)}% thuế thu nhập cá nhân, tính trên cả lần rút. `
          : ""}
        Website không chuyển tiền: sharejob.vn chuyển khoản ở ngân hàng rồi ghi nhận tại đây. Số dư là số ghi nhận,
        không phải tiền gửi hay ví điện tử.
      </p>

      <Panel
        title="Rời chương trình"
        description={
          data.owed
            ? `Bạn còn ${formatNumber(data.owed)} khoản hoa hồng chưa nhận nên chưa rời được. Rút hết hoặc chờ các khoản đang chờ rồi quay lại.`
            : "Xoá hồ sơ cộng tác viên, link giới thiệu, tài khoản nhận tiền và danh tính đã nhập. Các lần chi đã nhận vẫn được giữ làm chứng từ."
        }
      >
        {data.owed ? (
          <p className="text-sm text-muted-foreground">
            Muốn xoá cả tài khoản sharejob.vn, bạn vào{" "}
            <Link href="/app/quyen-du-lieu" className={link}>
              Quyền dữ liệu của tôi
            </Link>
            .
          </p>
        ) : (
          <LeaveProgramButton />
        )}
      </Panel>
    </>
  );
}
