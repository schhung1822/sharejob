import "server-only";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { decryptOptional } from "@/lib/crypto";
import { startOfVnDay } from "@/lib/format";
import { APPLICATION_STATUSES, type ApplicationStatusKey } from "@/lib/job-application";

/**
 * Hộp thư hồ sơ của doanh nghiệp (người đăng tin): đọc danh sách, ghi nhật ký mở/tải CV, đổi trạng thái.
 * Mọi hàm nhận `ownerId` hoặc đã được người gọi kiểm tra quyền bằng `applicationViewerRole` (src/lib/job-application.ts):
 * người gọi chịu trách nhiệm kiểm tra đăng nhập, doanh nghiệp đã xác minh và công tắc `jobs.applicationViewEnabled`.
 * Không có AI trong luồng này.
 */

/**
 * Hồ sơ của ứng viên đã xoá tài khoản (đang chờ job xoá cứng) không hiện cho doanh nghiệp: họ tên, lời nhắn và CV phải
 * biến khỏi hộp thư ngay khi ứng viên bấm xoá, không chờ hàng đợi.
 */
const ACTIVE_APPLICANT = { status: "ACTIVE" } as const;

export type InboxPosting = {
  id: string;
  slug: string;
  title: string;
  status: string;
  deadline: Date | null;
  companyName: string;
  taxCode: string | null;
  legalName: string | null;
  verified: boolean;
};

/** Tin của chính người này (kèm tình trạng xác minh doanh nghiệp); tin của người khác → null. */
export async function getInboxPosting(ownerId: string, postingId: string): Promise<InboxPosting | null> {
  const row = await db.jobPosting.findFirst({
    where: { id: postingId, employer: { ownerId } },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      deadline: true,
      employer: { select: { name: true, taxCode: true, legalName: true, verifiedAt: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: row.status,
    deadline: row.deadline,
    companyName: row.employer.name,
    taxCode: row.employer.taxCode,
    legalName: row.employer.legalName,
    verified: row.employer.verifiedAt !== null,
  };
}

export type ApplicationCounts = { total: number; fresh: number };

/** Số hồ sơ còn hiệu lực (chưa rút) và số hồ sơ mới (chưa xem) của từng tin thuộc người này. */
export async function applicationCountsByPosting(ownerId: string): Promise<Map<string, ApplicationCounts>> {
  const rows = await db.jobApplication.groupBy({
    by: ["postingId", "status"],
    where: { status: { not: "WITHDRAWN" }, applicant: ACTIVE_APPLICANT, posting: { employer: { ownerId } } },
    _count: { _all: true },
  });
  const out = new Map<string, ApplicationCounts>();
  for (const r of rows) {
    const cur = out.get(r.postingId) ?? { total: 0, fresh: 0 };
    cur.total += r._count._all;
    if (r.status === "SUBMITTED") cur.fresh += r._count._all;
    out.set(r.postingId, cur);
  }
  return out;
}

/** Số hồ sơ theo từng trạng thái của một tin (cho các nút lọc). */
export async function inboxStatusCounts(postingId: string): Promise<Record<ApplicationStatusKey, number>> {
  const rows = await db.jobApplication.groupBy({
    by: ["status"],
    where: { postingId, applicant: ACTIVE_APPLICANT },
    _count: { _all: true },
  });
  const out = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatusKey, number>;
  for (const r of rows) out[r.status] = r._count._all;
  return out;
}

export type InboxItem = {
  id: string;
  status: ApplicationStatusKey;
  /** Họ tên ghi trên CV; null khi hồ sơ cũ chưa lưu hoặc đã rút */
  applicantName: string | null;
  cvTitle: string;
  message: string | null;
  statusNote: string | null;
  createdAt: Date;
  statusAt: Date;
  viewedAt: Date | null;
  views: number;
  downloads: number;
};

const INBOX_PAGE = 200;

/** Hồ sơ của một tin, mới nhất trước. Hồ sơ đã rút chỉ còn dòng trạng thái (không tên, không CV). */
export async function listInbox(postingId: string, status: ApplicationStatusKey | null): Promise<InboxItem[]> {
  const rows = await db.jobApplication.findMany({
    where: { postingId, applicant: ACTIVE_APPLICANT, ...(status ? { status } : {}) },
    orderBy: { createdAt: "desc" },
    take: INBOX_PAGE,
    select: {
      id: true,
      status: true,
      applicantNameEnc: true,
      cvTitle: true,
      messageEnc: true,
      statusNoteEnc: true,
      createdAt: true,
      statusAt: true,
      viewedAt: true,
    },
  });
  if (!rows.length) return [];
  const counts = await db.jobApplicationAccess.groupBy({
    by: ["applicationId", "kind"],
    where: { applicationId: { in: rows.map((r) => r.id) } },
    _count: { _all: true },
  });
  const count = (id: string, kind: "VIEW" | "DOWNLOAD") =>
    counts.find((c) => c.applicationId === id && c.kind === kind)?._count._all ?? 0;
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    applicantName: decryptOptional(r.applicantNameEnc),
    cvTitle: r.cvTitle,
    message: decryptOptional(r.messageEnc),
    statusNote: decryptOptional(r.statusNoteEnc),
    createdAt: r.createdAt,
    statusAt: r.statusAt,
    viewedAt: r.viewedAt,
    views: count(r.id, "VIEW"),
    downloads: count(r.id, "DOWNLOAD"),
  }));
}

/** Hồ sơ và thông tin chủ tin, để action đổi trạng thái kiểm tra quyền bằng `applicationViewerRole`. */
export function getApplicationForEmployer(id: string) {
  return db.jobApplication.findUnique({
    where: { id },
    select: {
      id: true,
      applicantId: true,
      status: true,
      statusNoteEnc: true,
      postingTitle: true,
      companyName: true,
      applicant: { select: { status: true } },
      posting: {
        select: {
          id: true,
          title: true,
          employer: { select: { name: true, ownerId: true, verifiedAt: true, owner: { select: { status: true } } } },
        },
      },
    },
  });
}

/** Số bản CV tài khoản này đã mở xem hoặc tải từ 0 giờ hôm nay (giờ Việt Nam) - đếm từ nhật ký nên bền qua khởi động lại. */
export function countAccessToday(viewerId: string, now: Date = new Date()): Promise<number> {
  return db.jobApplicationAccess.count({ where: { viewerId, at: { gte: startOfVnDay(now) } } });
}

/**
 * Ghi nhật ký doanh nghiệp mở xem hoặc tải CV, trong MỘT giao dịch: thêm dòng nhật ký, đặt `viewedAt` (lần đầu) và chuyển
 * "Đã nộp" thành "Nhà tuyển dụng đã xem". Chỉ gọi khi CV thực sự được mở (không phải khi danh sách hiện ra).
 * Hồ sơ đã rút giữa chừng thì không ghi gì và báo lỗi.
 */
export async function recordAccess(
  applicationId: string,
  viewerId: string,
  kind: "VIEW" | "DOWNLOAD",
  now: Date = new Date(),
): Promise<void> {
  await db.$transaction(async (tx) => {
    const app = await tx.jobApplication.findUnique({
      where: { id: applicationId },
      select: { status: true, viewedAt: true, applicant: { select: { status: true } } },
    });
    if (!app || app.status === "WITHDRAWN" || app.applicant.status !== "ACTIVE")
      throw new ActionError("Ứng viên đã rút hồ sơ này.");
    await tx.jobApplicationAccess.create({ data: { applicationId, viewerId, kind, at: now } });
    if (app.status === "SUBMITTED") {
      await tx.jobApplication.updateMany({
        where: { id: applicationId, status: "SUBMITTED" },
        data: { status: "VIEWED", statusAt: now, viewedAt: app.viewedAt ?? now },
      });
    } else if (!app.viewedAt) {
      await tx.jobApplication.update({ where: { id: applicationId }, data: { viewedAt: now } });
    }
  });
}

/**
 * Đặt trạng thái và ghi chú (đã mã hoá) cho hồ sơ chưa rút. `updateMany` có điều kiện để ứng viên rút hồ sơ giữa chừng
 * thì không bị ghi đè trạng thái "Đã rút".
 */
export async function setApplicationStatus(
  id: string,
  status: ApplicationStatusKey,
  statusNoteEnc: string | null,
  now: Date = new Date(),
): Promise<void> {
  const res = await db.jobApplication.updateMany({
    where: { id, status: { not: "WITHDRAWN" } },
    data: { status, statusNoteEnc, statusAt: now },
  });
  if (!res.count) throw new ActionError("Ứng viên đã rút hồ sơ này nên bạn không cập nhật được.");
}
