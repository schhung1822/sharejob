import "server-only";
import type { Prisma } from "@prisma/client";
import { ActionError } from "@/lib/action";
import { db } from "@/lib/db";
import { readCvTitle } from "./title";
import { decryptOptional } from "@/lib/crypto";
import { startOfVnDay } from "@/lib/format";
import { APPLICATION_STATUSES, type ApplicationStatusKey } from "@/lib/job-application";
import { trackReferral } from "@/server/collaborator/referral";
import { RESPONSE_STATUSES, parseOfferStored, parseScreening, type Offer, type ScreeningItem } from "@/lib/hiring";

/**
 * Hộp thư hồ sơ của doanh nghiệp (người đăng tin): đọc danh sách, ghi nhật ký mở/tải CV, đổi trạng thái.
 * Mọi hàm nhận `ownerId` hoặc đã được người gọi kiểm tra quyền bằng `applicationViewerRole` (src/lib/job-application.ts):
 * người gọi chịu trách nhiệm kiểm tra đăng nhập, doanh nghiệp đã xác minh và công tắc `jobs.applicationViewEnabled`.
 * Không có AI trong luồng này.
 */

/**
 * Hồ sơ của ứng viên đã xoá tài khoản (đang chờ job xoá cứng) không hiện cho doanh nghiệp: họ tên, lời nhắn và CV phải
 * biến khỏi hộp thư ngay khi ứng viên bấm xoá, không chờ hàng đợi.
 * Hồ sơ tuyển hộ sharejob.vn chưa chuyển (`heldAt`) cũng không hiện ở danh sách lẫn số đếm nào của doanh nghiệp.
 */
const VISIBLE = { applicant: { status: "ACTIVE" }, heldAt: null } as const;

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
    where: { status: { not: "WITHDRAWN" }, ...VISIBLE, posting: { employer: { ownerId } } },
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
    where: { postingId, ...VISIBLE },
    _count: { _all: true },
  });
  const out = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatusKey, number>;
  for (const r of rows) out[r.status] = r._count._all;
  return out;
}

export type InboxItem = {
  id: string;
  /** Tin mà hồ sơ này nộp vào (cần cho hộp thư tổng hợp nhiều tin) */
  postingId: string;
  postingTitle: string;
  status: ApplicationStatusKey;
  /** Họ tên ghi trên CV; null khi hồ sơ cũ chưa lưu hoặc đã rút */
  applicantName: string | null;
  cvTitle: string;
  /** Tệp ứng viên tự tải lên (không phải CV tạo trên sharejob.vn, hệ thống không quét virus) */
  fromUpload: boolean;
  message: string | null;
  statusNote: string | null;
  /** Lịch phỏng vấn (chỉ có khi trạng thái là "Mời phỏng vấn") */
  interviewAt: Date | null;
  interviewPlace: string | null;
  /** Câu hỏi sàng lọc và câu trả lời của ứng viên */
  screening: ScreeningItem[];
  rejectReason: string | null;
  offer: Offer | null;
  createdAt: Date;
  statusAt: Date;
  viewedAt: Date | null;
  views: number;
  downloads: number;
  /** Hồ sơ đến từ giới thiệu của cộng tác viên (phát sinh phí tuyển hộ khi nhận người) */
  referred: boolean;
  /** Nhận xét của cộng tác viên (kênh Tuyển hộ, khi ứng viên chưa ngừng chia sẻ) */
  pitch: string | null;
  interviewRound: number | null;
};

const INBOX_PAGE = 200;

/** Hồ sơ của một tin, mới nhất trước. Hồ sơ đã rút chỉ còn dòng trạng thái (không tên, không CV). */
export function listInbox(postingId: string, status: ApplicationStatusKey | null): Promise<InboxItem[]> {
  return readInbox({ postingId, ...(status ? { status } : {}) });
}

/**
 * Hồ sơ của MỌI tin thuộc người này mà doanh nghiệp đã được xác minh (hộp thư tổng hợp), mới nhất trước. Lọc theo tin
 * và trạng thái là tuỳ chọn. Tin của doanh nghiệp chưa xác minh không vào đây: người đăng chưa xem được hồ sơ của chúng.
 */
export function listInboxAll(
  ownerId: string,
  opts: { status: ApplicationStatusKey | null; postingId: string | null },
): Promise<InboxItem[]> {
  return readInbox({
    ...(opts.postingId ? { postingId: opts.postingId } : {}),
    ...(opts.status ? { status: opts.status } : {}),
    posting: { employer: { ownerId, verifiedAt: { not: null } } },
  });
}

/** Số hồ sơ theo từng trạng thái trên mọi tin đã xác minh của người này (hoặc một tin trong số đó). */
export async function inboxStatusCountsAll(
  ownerId: string,
  postingId: string | null,
): Promise<Record<ApplicationStatusKey, number>> {
  const rows = await db.jobApplication.groupBy({
    by: ["status"],
    where: {
      ...VISIBLE,
      ...(postingId ? { postingId } : {}),
      posting: { employer: { ownerId, verifiedAt: { not: null } } },
    },
    _count: { _all: true },
  });
  const out = Object.fromEntries(APPLICATION_STATUSES.map((s) => [s, 0])) as Record<ApplicationStatusKey, number>;
  for (const r of rows) out[r.status] = r._count._all;
  return out;
}

/** Số hồ sơ còn hiệu lực đang bị giữ vì doanh nghiệp của tin chưa được xác minh (chỉ để báo, không đọc nội dung). */
export function lockedApplicationCount(ownerId: string): Promise<number> {
  return db.jobApplication.count({
    where: {
      status: { not: "WITHDRAWN" },
      ...VISIBLE,
      posting: { employer: { ownerId, verifiedAt: null } },
    },
  });
}

/** Tin của người này có hồ sơ (kể cả đã rút), để lọc ở hộp thư tổng hợp; mới nhất trước. */
export async function postingsWithApplications(ownerId: string): Promise<Array<{ id: string; title: string }>> {
  return db.jobPosting.findMany({
    where: {
      employer: { ownerId, verifiedAt: { not: null } },
      applications: { some: VISIBLE },
    },
    orderBy: { updatedAt: "desc" },
    select: { id: true, title: true },
    take: 100,
  });
}

async function readInbox(where: Prisma.JobApplicationWhereInput): Promise<InboxItem[]> {
  const rows = await db.jobApplication.findMany({
    where: { ...where, ...VISIBLE },
    orderBy: { createdAt: "desc" },
    take: INBOX_PAGE,
    select: {
      id: true,
      postingId: true,
      postingTitle: true,
      posting: { select: { title: true } },
      status: true,
      applicantNameEnc: true,
      cvTitle: true,
      fromUpload: true,
      messageEnc: true,
      statusNoteEnc: true,
      interviewAt: true,
      interviewPlaceEnc: true,
      screeningEnc: true,
      rejectReasonEnc: true,
      offerEnc: true,
      createdAt: true,
      statusAt: true,
      viewedAt: true,
      interviewRound: true,
      referral: { select: { revokedAt: true, invite: { select: { pitchEnc: true } } } },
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
    postingId: r.postingId,
    postingTitle: r.postingTitle || r.posting.title,
    status: r.status,
    applicantName: decryptOptional(r.applicantNameEnc),
    cvTitle: readCvTitle(r.cvTitle, r.fromUpload),
    fromUpload: r.fromUpload,
    message: decryptOptional(r.messageEnc),
    statusNote: decryptOptional(r.statusNoteEnc),
    interviewAt: r.interviewAt,
    interviewPlace: decryptOptional(r.interviewPlaceEnc),
    screening: parseScreening(decryptOptional(r.screeningEnc)),
    rejectReason: decryptOptional(r.rejectReasonEnc),
    offer: parseOfferStored(decryptOptional(r.offerEnc)),
    createdAt: r.createdAt,
    statusAt: r.statusAt,
    viewedAt: r.viewedAt,
    views: count(r.id, "VIEW"),
    downloads: count(r.id, "DOWNLOAD"),
    referred: Boolean(r.referral && !r.referral.revokedAt),
    pitch: r.referral && !r.referral.revokedAt ? decryptOptional(r.referral.invite?.pitchEnc) : null,
    interviewRound: r.interviewRound ?? null,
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
      heldAt: true,
      statusNoteEnc: true,
      interviewAt: true,
      interviewRound: true,
      interviewPlaceEnc: true,
      rejectReasonEnc: true,
      offerEnc: true,
      postingTitle: true,
      companyName: true,
      applicant: { select: { status: true } },
      posting: {
        select: {
          id: true,
          title: true,
          employer: {
            select: {
              name: true,
              ownerId: true,
              verifiedAt: true,
              managed: true,
              owner: { select: { status: true } },
            },
          },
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
  const firstView = await db.$transaction(async (tx) => {
    const app = await tx.jobApplication.findUnique({
      where: { id: applicationId },
      select: { status: true, viewedAt: true, heldAt: true, applicant: { select: { status: true } } },
    });
    if (!app || app.heldAt || app.status === "WITHDRAWN" || app.applicant.status !== "ACTIVE")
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
    return app.status === "SUBMITTED";
  });
  if (firstView) await trackReferral(applicationId, { status: "VIEWED" });
}

/**
 * Đặt trạng thái và ghi chú (đã mã hoá) cho hồ sơ chưa rút. `updateMany` có điều kiện để ứng viên rút hồ sơ giữa chừng
 * thì không bị ghi đè trạng thái "Đã rút".
 */
export async function setApplicationStatus(
  id: string,
  status: ApplicationStatusKey,
  statusNoteEnc: string | null,
  details: {
    at: Date | null;
    placeEnc: string | null;
    round?: number | null;
    rejectReasonEnc?: string;
    offerEnc?: string;
  } = {
    at: null,
    placeEnc: null,
  },
  now: Date = new Date(),
): Promise<void> {
  const res = await db.jobApplication.updateMany({
    where: { id, heldAt: null, status: { not: "WITHDRAWN" } },
    // Đổi lịch (hoặc bỏ lịch) thì đặt lại dấu "đã nhắc" để giờ hẹn mới được nhắc
    data: {
      status,
      statusNoteEnc,
      statusAt: now,
      interviewAt: details.at,
      interviewPlaceEnc: details.placeEnc,
      interviewRound: details.round ?? null,
      interviewRemindedAt: null,
      rejectReasonEnc: details.rejectReasonEnc ?? null,
      offerEnc: details.offerEnc ?? null,
    },
  });
  if (!res.count) throw new ActionError("Ứng viên đã rút hồ sơ này nên bạn không cập nhật được.");
  // Mốc trả lời đầu tiên, dùng cho tỉ lệ phản hồi: chỉ ghi một lần
  if (RESPONSE_STATUSES.includes(status))
    await db.jobApplication.updateMany({ where: { id, firstResponseAt: null }, data: { firstResponseAt: now } });
}
