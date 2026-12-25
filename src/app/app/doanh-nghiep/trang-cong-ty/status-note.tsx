import { ToneBadge } from "@/app/admin/_components/ui";
import { COMPANY_PAGE_STATUS_LABELS, COMPANY_PAGE_STATUS_TONES, type CompanyPageStatus } from "@/lib/company-page";

/** Một câu nói trang đang ở đâu và bước tiếp theo là gì. */
function hint({ status, live, verified }: { status: CompanyPageStatus | null; live: boolean; verified: boolean }) {
  if (status === "PENDING")
    return verified
      ? live
        ? "Khách vẫn thấy bản cũ cho tới khi bản mới được duyệt."
        : "Trang hiển thị sau khi quản trị viên duyệt."
      : "Trang được duyệt sau khi doanh nghiệp của bạn được xác minh.";
  if (status === "REJECTED") return "Bạn sửa theo lời nhắn rồi gửi lại.";
  if (status === "PUBLISHED")
    return live ? "Khách đang xem được trang này." : "Trang tạm ẩn vì doanh nghiệp chưa được xác minh.";
  if (status === "DRAFT") return live ? "Khách đang thấy bản đã duyệt trước đó." : "Chưa gửi duyệt.";
  return "Chưa có nội dung.";
}

export function CompanyPageStatusLine({
  status,
  live,
  verified,
  note,
}: {
  status: CompanyPageStatus | null;
  /** Khách đang xem được phần giới thiệu */
  live: boolean;
  verified: boolean;
  note: string | null;
}) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <ToneBadge tone={status ? COMPANY_PAGE_STATUS_TONES[status] : "neutral"}>
          {status ? COMPANY_PAGE_STATUS_LABELS[status] : "Chưa soạn"}
        </ToneBadge>
        <p className="text-sm text-muted-foreground">{hint({ status, live, verified })}</p>
      </div>
      {note ? (
        <p className="rounded-xl bg-muted px-3 py-2.5 text-sm break-words whitespace-pre-line">
          <strong className="font-semibold">Lời nhắn từ sharejob.vn:</strong> {note}
        </p>
      ) : null}
    </div>
  );
}
