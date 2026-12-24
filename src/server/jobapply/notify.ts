import "server-only";
import { db } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import {
  STATUS_NOTICE_TEXT,
  STATUS_NOTIFY_STATUSES,
  applicationCode,
  type ApplicationStatusKey,
} from "@/lib/job-application";
import { resumeHref } from "@/lib/resume-path";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

/**
 * Email giao dịch quanh hồ sơ ứng tuyển. Không email nào mang tên, email, số điện thoại hay nội dung hồ sơ của ứng viên,
 * và không mang ghi chú của doanh nghiệp (ghi chú chỉ hiện trong tài khoản): chỉ tên vị trí, tên công ty, trạng thái và link.
 * Mẫu sửa ở Admin › Mẫu tin (application_received, application_status, application_withdrawn, application_pending).
 * Mọi hàm gửi KHÔNG BAO GIỜ ném lỗi: gửi lỗi không được làm hỏng thao tác nộp, đổi trạng thái hay rút hồ sơ.
 */

const ONE_LINE = (text: string) => text.replace(/\s+/g, " ").trim();
const HOUR_MS = 3_600_000;

/** Thuần (không DB): khoá mẫu và biến của từng loại email. `base` = địa chỉ gốc website, không có "/" cuối. */
export type ApplicationNotice =
  | { kind: "received"; postingId: string; title: string }
  | { kind: "status"; title: string; company: string; status: ApplicationStatusKey; interviewAt?: Date | null }
  | { kind: "interview"; title: string; company: string; interviewAt: Date }
  | { kind: "withdrawn"; postingId: string; title: string }
  | { kind: "pending"; postingId: string; title: string; count: number };

export function applicationNoticeMessage(
  base: string,
  notice: ApplicationNotice,
): {
  key:
    | "application_received"
    | "application_status"
    | "application_withdrawn"
    | "application_pending"
    | "interview_reminder";
  vars: Record<string, string>;
} | null {
  if (notice.kind === "pending")
    return {
      key: "application_pending",
      vars: {
        jobTitle: ONE_LINE(notice.title),
        count: String(notice.count),
        link: `${base}${resumeHref(`/app/tin-tuyen-dung/${notice.postingId}/ho-so`)}`,
      },
    };
  if (notice.kind === "interview")
    // Chỉ giờ hẹn: địa điểm và ghi chú của doanh nghiệp chỉ hiện trong tài khoản, không đi qua email
    return {
      key: "interview_reminder",
      vars: {
        jobTitle: ONE_LINE(notice.title),
        company: ONE_LINE(notice.company),
        interviewAt: formatDateTime(notice.interviewAt),
        link: `${base}${resumeHref("/app/ung-tuyen")}`,
      },
    };
  if (notice.kind === "status") {
    const base0 = STATUS_NOTICE_TEXT[notice.status];
    if (!base0) return null;
    // "được mời phỏng vấn vào 09:00 · 20/12/2026" khi doanh nghiệp đã đặt giờ hẹn
    const statusText =
      notice.status === "INTERVIEW" && notice.interviewAt
        ? `${base0} vào ${formatDateTime(notice.interviewAt)}`
        : base0;
    return {
      key: "application_status",
      vars: {
        jobTitle: ONE_LINE(notice.title),
        company: ONE_LINE(notice.company),
        statusText,
        link: `${base}${resumeHref("/app/ung-tuyen")}`,
      },
    };
  }
  return {
    key: notice.kind === "received" ? "application_received" : "application_withdrawn",
    vars: {
      jobTitle: ONE_LINE(notice.title),
      link: `${base}${resumeHref(`/app/tin-tuyen-dung/${notice.postingId}/ho-so`)}`,
    },
  };
}

async function send(userId: string, notice: ApplicationNotice) {
  const message = applicationNoticeMessage(await appBaseUrl(), notice);
  if (message) await sendTransactional(userId, message.key, message.vars);
}

/** Tin sharejob.vn nhận hồ sơ thay: báo về hộp thư hỗ trợ, link mở hộp hồ sơ ở khu quản trị. */
async function sendToPlatform(ownerId: string, notice: Extract<ApplicationNotice, { postingId: string }>) {
  const to = (await getSetting("site")).supportEmail.trim();
  if (!to) return;
  const base = await appBaseUrl();
  const message = applicationNoticeMessage(base, notice);
  if (!message) return;
  const link = `${base}/admin/tin-tuyen-dung/${notice.postingId}/ho-so`;
  await sendTransactional(ownerId, message.key, { ...message.vars, link }, { toEmail: to });
}

/**
 * Báo người đăng có hồ sơ mới: chỉ khi doanh nghiệp đã xác minh (xem được hồ sơ), tài khoản còn hoạt động, cài đặt bật,
 * và tối đa một email mỗi giờ cho mỗi tin (đánh dấu nguyên tử trong DB nên nhiều hồ sơ cùng lúc chỉ gửi một email).
 */
export async function notifyEmployerOfApplication(postingId: string, now: Date = new Date()): Promise<void> {
  try {
    const enabled = (await getSetting("jobs")).applicationNotifyEmployer;
    const posting = await db.jobPosting.findUnique({
      where: { id: postingId },
      select: {
        title: true,
        employer: { select: { ownerId: true, verifiedAt: true, managed: true, owner: { select: { status: true } } } },
      },
    });
    if (!posting || posting.employer.verifiedAt === null || posting.employer.owner.status !== "ACTIVE") return;
    // Tin sharejob.vn nhận thay luôn báo: không báo thì không ai biết có hồ sơ để gửi đi
    if (!enabled && !posting.employer.managed) return;
    const claimed = await db.jobPosting.updateMany({
      where: {
        id: postingId,
        OR: [{ lastApplicationNoticeAt: null }, { lastApplicationNoticeAt: { lt: new Date(now.getTime() - HOUR_MS) } }],
      },
      data: { lastApplicationNoticeAt: now },
    });
    if (!claimed.count) return;
    const notice = { kind: "received", postingId, title: posting.title } as const;
    if (posting.employer.managed) await sendToPlatform(posting.employer.ownerId, notice);
    else await send(posting.employer.ownerId, notice);
  } catch (e) {
    console.error("[jobapply] không gửi được email báo hồ sơ mới:", errorSummary(e));
  }
}

/**
 * Báo ứng viên khi doanh nghiệp chuyển hồ sơ sang trạng thái có ý nghĩa (rút gọn, phỏng vấn, đề nghị, nhận việc, chưa phù
 * hợp). "Đã xem" không báo (tự động). Tối đa 5 email mỗi hồ sơ mỗi ngày để doanh nghiệp bấm qua lại không làm phiền ứng viên.
 */
export async function notifyApplicantOfStatus(
  application: {
    id: string;
    applicantId: string;
    postingTitle: string;
    companyName: string;
    /** Giờ hẹn phỏng vấn (chỉ khi trạng thái là "Mời phỏng vấn") */
    interviewAt?: Date | null;
  },
  status: ApplicationStatusKey,
): Promise<void> {
  try {
    if (!STATUS_NOTIFY_STATUSES.includes(status)) return;
    if (!(await getSetting("jobs")).applicationNotifyCandidate) return;
    const user = await db.user.findUnique({ where: { id: application.applicantId }, select: { status: true } });
    if (!user || user.status !== "ACTIVE") return;
    const quota = await hitRateLimit(`apply-status:${application.id}`, "day", 5);
    if (!quota.ok) return;
    await send(application.applicantId, {
      kind: "status",
      title: application.postingTitle,
      company: application.companyName,
      status,
      interviewAt: application.interviewAt ?? null,
    });
  } catch (e) {
    console.error("[jobapply] không gửi được email báo trạng thái hồ sơ:", errorSummary(e));
  }
}

/** Hồ sơ tuyển hộ chưa được sharejob.vn chuyển: báo ứng viên lý do và cách nộp trực tiếp. Không ném lỗi. */
export async function notifyApplicantNotForwarded(
  application: { applicantId: string; postingTitle: string; companyName: string },
  reason: string,
): Promise<void> {
  try {
    const user = await db.user.findUnique({ where: { id: application.applicantId }, select: { status: true } });
    if (user?.status !== "ACTIVE") return;
    await sendTransactional(application.applicantId, "application_not_forwarded", {
      jobTitle: ONE_LINE(application.postingTitle),
      company: ONE_LINE(application.companyName),
      detail: ONE_LINE(reason),
      link: `${await appBaseUrl()}${resumeHref("/app/ung-tuyen")}`,
    });
  } catch (e) {
    console.error("[jobapply] không gửi được email báo hồ sơ chưa chuyển:", errorSummary(e));
  }
}

/** Nhắc người đăng về số hồ sơ chưa được trả lời (đã đánh dấu "đã nhắc" trước khi gọi). Không ném lỗi. */
export async function notifyEmployerOfPending(postingId: string, count: number): Promise<void> {
  try {
    const posting = await db.jobPosting.findUnique({
      where: { id: postingId },
      select: { title: true, employer: { select: { ownerId: true } } },
    });
    if (!posting) return;
    await send(posting.employer.ownerId, { kind: "pending", postingId, title: posting.title, count });
  } catch (e) {
    console.error("[jobapply] không gửi được email nhắc hồ sơ chờ:", errorSummary(e));
  }
}

/** Nhắc ứng viên trước giờ phỏng vấn (gọi từ bước bảo trì hằng ngày; đã đánh dấu "đã nhắc" trước khi gọi). Không ném lỗi. */
export async function notifyApplicantOfInterview(a: {
  applicantId: string;
  postingTitle: string;
  companyName: string;
  interviewAt: Date;
}): Promise<void> {
  try {
    await send(a.applicantId, {
      kind: "interview",
      title: a.postingTitle,
      company: a.companyName,
      interviewAt: a.interviewAt,
    });
  } catch (e) {
    console.error("[jobapply] không gửi được email nhắc phỏng vấn:", errorSummary(e));
  }
}

/**
 * Báo người đăng khi ứng viên rút hồ sơ (hoặc xoá tài khoản) SAU KHI họ đã mở xem hoặc tải CV: nhắc xoá bản đã tải về hoặc
 * lưu riêng (Điều khoản mục 4b.7). Chưa mở thì không có gì để xoá nên không báo.
 */
export async function notifyEmployerOfWithdrawal(postingId: string, applicationId?: string): Promise<void> {
  try {
    const posting = await db.jobPosting.findUnique({
      where: { id: postingId },
      select: {
        title: true,
        employer: { select: { ownerId: true, managed: true, owner: { select: { status: true } } } },
      },
    });
    if (!posting || posting.employer.owner.status !== "ACTIVE") return;
    const notice = { kind: "withdrawn", postingId, title: posting.title } as const;
    // sharejob.vn đã nhận thay thì phải biết hồ sơ nào để báo doanh nghiệp xoá bản đã gửi
    const code = applicationId ? ` · mã hồ sơ ${applicationCode(applicationId)}` : "";
    if (posting.employer.managed)
      await sendToPlatform(posting.employer.ownerId, { ...notice, title: `${posting.title}${code}` });
    else await send(posting.employer.ownerId, notice);
  } catch (e) {
    console.error("[jobapply] không gửi được email báo ứng viên rút hồ sơ:", errorSummary(e));
  }
}

export type WithdrawalNotice = { postingId: string; applicationId: string };

/**
 * Trước khi xoá tài khoản ứng viên: các tin mà doanh nghiệp đã mở xem hoặc tải hồ sơ của họ (hồ sơ còn hiệu lực).
 * Gọi TRƯỚC khi xoá (hồ sơ bị xoá theo tài khoản), gửi bằng `notifyEmployerOfWithdrawal` SAU khi xoá xong.
 */
export async function postingsWithOpenedApplications(applicantId: string): Promise<WithdrawalNotice[]> {
  const rows = await db.jobApplication.findMany({
    where: { applicantId, status: { not: "WITHDRAWN" }, accesses: { some: {} } },
    select: { id: true, postingId: true },
  });
  return [...new Map(rows.map((r) => [r.postingId, r.id]))].map(([postingId, applicationId]) => ({
    postingId,
    applicationId,
  }));
}
