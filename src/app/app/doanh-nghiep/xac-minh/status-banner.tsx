import { ToneBadge } from "@/app/admin/_components/ui";
import {
  EMPLOYER_STATUS_HINTS,
  EMPLOYER_STATUS_LABELS,
  EMPLOYER_STATUS_TONES,
  type EmployerStatus,
} from "@/lib/employer-verify";

/**
 * Trạng thái xác minh, một câu giải thích, và lời nhắn của quản trị viên khi cần bổ sung hoặc bị từ chối.
 * `compact`: dùng bên trong thẻ khác (danh sách) - không viền riêng, không thêm vùng điều hướng lặp lại.
 */
export function EmployerStatusBanner({
  status,
  note,
  compact = false,
}: {
  status: EmployerStatus;
  note: string | null;
  compact?: boolean;
}) {
  const showNote = note && (status === "NEEDS_INFO" || status === "REJECTED");
  const Wrapper = compact ? "div" : "section";
  return (
    <Wrapper
      className={compact ? "flex flex-col gap-2" : "flex flex-col gap-2 rounded-2xl border bg-card p-4 md:p-5"}
      aria-label={compact ? undefined : "Tình trạng xác minh"}
    >
      <div className="flex flex-wrap items-center gap-2">
        <ToneBadge tone={EMPLOYER_STATUS_TONES[status]}>{EMPLOYER_STATUS_LABELS[status]}</ToneBadge>
        <p className="text-sm text-muted-foreground">{EMPLOYER_STATUS_HINTS[status]}</p>
      </div>
      {showNote ? (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm break-words whitespace-pre-line">
          <strong className="font-semibold">Lời nhắn từ sharejob.vn:</strong> {note}
        </p>
      ) : null}
    </Wrapper>
  );
}

/** Thông báo khi Chính sách bảo mật hoặc Điều khoản chưa đủ mới để nhận hồ sơ xác minh. */
export function EmployerClosedNotice() {
  return (
    <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
      Xác minh chưa mở vì Chính sách bảo mật và Điều khoản dịch vụ đang được cập nhật. Bạn quay lại sau nhé.
    </p>
  );
}
