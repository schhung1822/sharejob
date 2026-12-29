import Link from "next/link";
import { ToneBadge } from "@/app/admin/_components/ui";
import { Button } from "@/components/ui/button";
import { EMPLOYER_STATUS_LABELS, type EmployerStatus } from "@/lib/employer-verify";
import { formatDate } from "@/lib/format";
import { POSTING_STATUS_LABELS, type PostingStatus } from "@/lib/job-posting";
import { daysLeft, type ExtendCheck } from "@/lib/posting-lifecycle";
import type { ServiceState } from "@/server/recruiting/requests";
import { PostingActions } from "./posting-actions";

const TONES: Record<PostingStatus, "warning" | "success" | "danger" | "neutral"> = {
  PENDING: "warning",
  PUBLISHED: "success",
  REJECTED: "danger",
  CLOSED: "neutral",
};

const VERIFY_LINK_LABELS: Record<EmployerStatus, string> = {
  DRAFT: "Gửi xác minh",
  PENDING: "Xem hồ sơ",
  NEEDS_INFO: "Bổ sung hồ sơ",
  VERIFIED: "Xem hồ sơ",
  REJECTED: "Xem lý do",
};

/** Tình trạng tuyển hộ chỉ để biết thì hiện thành chữ ở dòng thông tin, không chiếm chỗ của một nút. */
const SERVICE_STATUS: Partial<Record<ServiceState, string>> = {
  pending: "Tuyển hộ: chờ duyệt",
  open: "Đang tuyển hộ",
};

/** Link tới đúng hồ sơ xác minh của doanh nghiệp của tin (nhãn theo việc người đăng cần làm). */
function VerifyLink({ employer }: { employer: { id: string; verifyStatus: string } }) {
  const status = employer.verifyStatus as EmployerStatus;
  return (
    <Link
      href={`/app/doanh-nghiep/xac-minh/${employer.id}`}
      prefetch={false}
      className="font-medium text-primary underline underline-offset-4"
    >
      {VERIFY_LINK_LABELS[status] ?? "Xem hồ sơ"}
    </Link>
  );
}

/** Dữ liệu thuần một tin cho một hàng của danh sách (đủ để dựng hàng mà không cần cơ sở dữ liệu). */
export type PostingRowData = {
  id: string;
  slug: string;
  title: string;
  status: PostingStatus;
  updatedAt: Date;
  deadline: Date | null;
  acceptApplications: boolean;
  rejectReason: string | null;
  employer: { id: string; name: string; verifyStatus: EmployerStatus; verifiedAt: Date | null };
};

/** Một hàng của danh sách tin: tên và thông tin chính, trạng thái, hồ sơ, Sửa, và menu "..." cho các thao tác phụ. */
export function PostingRow({
  p,
  apps,
  ext,
  now,
  postingEnabled,
  extendWindowDays,
  service = null,
}: {
  p: PostingRowData;
  apps: { total: number; fresh: number };
  ext: ExtendCheck;
  now: Date;
  postingEnabled: boolean;
  extendWindowDays: number;
  /** Tình trạng tuyển hộ của tin; null = không hiện gì (dịch vụ đang đóng hoặc tin chưa đủ điều kiện) */
  service?: ServiceState | null;
}) {
  const expired = p.status === "PUBLISHED" && p.deadline !== null && p.deadline < now;
  const live = p.status === "PUBLISHED" && !expired;
  const showInbox = p.acceptApplications || apps.total > 0;
  const soon = live && p.deadline ? daysLeft(p.deadline, now) : null;
  const unverified = p.acceptApplications && !p.employer.verifiedAt;
  const noApply = !p.acceptApplications && p.status !== "CLOSED" && p.status !== "REJECTED";
  const cfg = { postingEnabled, extendWindowDays };
  const badge = (
    <ToneBadge tone={expired ? "neutral" : TONES[p.status]}>
      {expired ? "Hết hạn" : POSTING_STATUS_LABELS[p.status]}
    </ToneBadge>
  );
  return (
    <li key={p.id} className="flex flex-col gap-2 px-4 py-3 md:flex-row md:items-center md:gap-4 md:px-5">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <h2 className="line-clamp-2 text-[15px] font-semibold md:truncate" title={p.title}>
          {p.title}
        </h2>
        {/* Dòng thứ hai: chip trạng thái đứng đầu, rồi công ty và ngày (xuống dòng được trên màn hẹp) */}
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          {badge}
          <span>
            {p.employer.name} · Cập nhật {formatDate(p.updatedAt)}
            {live && p.deadline ? ` · Đến ${formatDate(p.deadline)}` : ""}
            {soon !== null && soon <= cfg.extendWindowDays ? ` (còn ${soon} ngày)` : ""}
          </span>
          {service && SERVICE_STATUS[service] ? (
            <Link
              href={`/app/tin-tuyen-dung/${p.id}/tuyen-ho`}
              prefetch={false}
              className="font-medium text-primary underline underline-offset-4"
            >
              {SERVICE_STATUS[service]}
            </Link>
          ) : null}
        </p>
        {unverified ? (
          <p className="text-sm text-warning-foreground">
            {EMPLOYER_STATUS_LABELS[p.employer.verifyStatus] ?? "Chờ xác minh"}: tin chỉ nhận hồ sơ sau khi doanh nghiệp
            được xác minh. <VerifyLink employer={p.employer} />
          </p>
        ) : null}
        {noApply ? (
          <p className="text-sm text-muted-foreground">
            Chưa nhận hồ sơ qua sharejob.vn.
            {cfg.postingEnabled ? " Bấm “Sửa tin”, khai mã số thuế và tên pháp lý rồi gửi duyệt lại." : ""}
          </p>
        ) : null}
        {p.status === "REJECTED" && p.rejectReason ? (
          <p className="truncate text-sm text-destructive" title={p.rejectReason}>
            Lý do: {p.rejectReason}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-2 md:shrink-0 md:justify-end">
        {showInbox ? (
          <Button asChild variant="outline" size="sm" className="max-md:h-10">
            <Link href={`/app/tin-tuyen-dung/${p.id}/ho-so`} prefetch={false}>
              Hồ sơ · {apps.total}
              {apps.fresh > 0 ? ` (${apps.fresh} mới)` : ""}
            </Link>
          </Button>
        ) : null}
        {service === "confirm" ? (
          <Button asChild variant="outline" size="sm" className="border-warning/60 bg-warning/10 max-md:h-10">
            <Link href={`/app/tin-tuyen-dung/${p.id}/tuyen-ho`} prefetch={false}>
              Đồng ý mức phí
            </Link>
          </Button>
        ) : null}
        {cfg.postingEnabled ? (
          <Button asChild variant="outline" size="sm" className="max-md:h-10">
            <Link href={`/app/tin-tuyen-dung/${p.id}`} prefetch={false}>
              {p.status === "PUBLISHED" || p.status === "PENDING" ? "Sửa tin" : "Sửa và gửi lại"}
            </Link>
          </Button>
        ) : null}
        <PostingActions
          id={p.id}
          slug={live ? p.slug : null}
          title={p.title}
          open={p.status === "PENDING" || live}
          extend={ext.ok ? { newDeadline: ext.newDeadline.toISOString(), expired: ext.expired } : null}
          canDuplicate={cfg.postingEnabled}
          canRecruit={service === "none"}
          applications={apps.total}
        />
      </div>
    </li>
  );
}
