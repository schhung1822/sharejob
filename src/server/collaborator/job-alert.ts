import "server-only";
import type { Prisma } from "@prisma/client";
import { commissionVnd } from "@/lib/collaborator";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { opensAt, type HeadhuntRules } from "@/lib/headhunt";
import {
  alertConsentText,
  alertDue,
  alertEmailBlock,
  alertEmailJobs,
  JOB_ALERT_MIN_MARKETING_VERSION,
  JOB_ALERT_MIN_PRIVACY_VERSION,
  JOB_ALERT_MIN_TERMS_VERSION,
  jobsSince,
  matchAlertJobs,
  type AlertEmailState,
  type AlertJob,
  type ChannelJob,
  type JobAlertCriteria,
} from "@/lib/job-alert";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { resumeHref } from "@/lib/resume-path";
import { isFilled } from "@/lib/setting-filled";
import { errorSummary } from "@/lib/utils";
import { identityCompanyName } from "@/server/identity/gate";
import { phoneDeploymentChecksSkipped } from "@/server/verification/account";
import { getPublishedDoc, hashContent } from "@/server/legal";
import { appBaseUrl } from "@/server/mcp/url";
import { emailSuppression, USER_OPT_OUT_REASONS } from "@/server/messaging/consent";
import { isWithinWindow } from "@/server/messaging/window";
import { getSetting } from "@/server/settings";
import { loadRank } from "./data";
import { loadCollaboratorGate } from "./gate";
import { loadHeadhuntGate } from "./headhunt-gate";
import { stopAlertEmail } from "./job-alert-core";
import { alertOffUrls } from "./job-alert-off";

/**
 * Theo dõi việc của cộng tác viên (đặc tả F-203). Module nội bộ: không hàm nào tự kiểm tra quyền, nơi gọi phải kiểm tra.
 * Tiêu chí theo dõi chỉ người đặt thấy và chỉ dùng để lọc việc cho chính họ: không dùng cho AI, MCP, chiến dịch hay
 * chọn người nhận tin quảng cáo (`tests/unit/collaborator-isolation.test.ts` canh).
 */

export const ALERT_PATH = "/app/cong-tac-vien/theo-doi";

export type JobAlertGate =
  | {
      open: true;
      /** Kênh Tuyển hộ có đang mở không: đóng thì chỉ theo dõi được kênh Chia sẻ link */
      headhunt: boolean;
      rules: HeadhuntRules;
      privacyVersion: string;
      /**
       * Phần email báo việc có đang mở không (công tắc riêng, mặc định TẮT, và Chính sách gửi tin đã có mục email báo
       * việc). Đóng thì không nhận đồng ý mới và không gửi email; tiêu chí và danh sách việc khớp vẫn dùng được.
       */
      email: boolean;
      consent: { text: string; hash: string };
    }
  | { open: false; reason: "disabled" | "program" | "docs" | "company" };

/**
 * Theo dõi việc chỉ mở khi Admin bật công tắc, chương trình cộng tác viên đang mở, Điều khoản (mục 4d.11) và Chính sách
 * bảo mật đã công bố bản nêu tiêu chí theo dõi, và tên pháp nhân đã điền (tên này nằm trong câu đồng ý nhận email). Đóng
 * thì không lưu tiêu chí mới và không gửi email; tắt email và xoá tiêu chí vẫn làm được.
 */
export async function loadJobAlertGate(): Promise<JobAlertGate> {
  const cfg = await getSetting("collaborator");
  if (!cfg.jobAlertEnabled) return { open: false, reason: "disabled" };
  const [program, headhunt, rules, company, marketing, legalEntity] = await Promise.all([
    loadCollaboratorGate(),
    loadHeadhuntGate(),
    getSetting("headhunt"),
    identityCompanyName(),
    getPublishedDoc("MARKETING"),
    getSetting("company"),
  ]);
  const senderReady = isFilled(legalEntity.address) && isFilled(legalEntity.email);
  if (!program.open) return { open: false, reason: "program" };
  if (
    !isDocVersionAtLeast(program.termsVersion, JOB_ALERT_MIN_TERMS_VERSION) ||
    !isDocVersionAtLeast(program.privacyVersion, JOB_ALERT_MIN_PRIVACY_VERSION)
  )
    return { open: false, reason: "docs" };
  if (!company) return { open: false, reason: "company" };
  const text = alertConsentText(company);
  return {
    open: true,
    headhunt: headhunt.open,
    rules,
    privacyVersion: program.privacyVersion,
    // Email còn cần Chính sách gửi tin và đủ thông tin người gửi in ở chân thư (địa chỉ, email của pháp nhân)
    email:
      cfg.jobAlertEmailEnabled &&
      marketing !== null &&
      isDocVersionAtLeast(marketing.version, JOB_ALERT_MIN_MARKETING_VERSION) &&
      (senderReady || phoneDeploymentChecksSkipped()),
    consent: { text, hash: hashContent(text) },
  };
}

const ALERT_SELECT = {
  fieldSlugs: true,
  provinceSlugs: true,
  minCommission: true,
  minSalary: true,
  headhunt: true,
  affiliate: true,
  email: true,
  consentHash: true,
  consentAt: true,
  notifiedAt: true,
  updatedAt: true,
} as const;

type AlertRow = Prisma.CollaboratorJobAlertGetPayload<{ select: typeof ALERT_SELECT }>;

export const criteriaOf = (row: AlertRow): JobAlertCriteria => ({
  fields: row.fieldSlugs,
  provinces: row.provinceSlugs,
  minCommission: row.minCommission,
  minSalary: row.minSalary,
  headhunt: row.headhunt,
  affiliate: row.affiliate,
});

/**
 * Địa chỉ email ĐĂNG NHẬP của tài khoản có đang bị chặn nhận email báo việc không (xem `alertEmailBlock`). Chỉ đọc mã băm
 * của địa chỉ, không giải mã.
 */
export async function alertBlockFor(userId: string, consentAt: Date | null): Promise<"optout" | "blocked" | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { emailHash: true } });
  if (!user) return "blocked";
  return alertEmailBlock(await emailSuppression(user.emailHash), consentAt, USER_OPT_OUT_REASONS);
}

/** Tình trạng email báo việc của một dòng tiêu chí, theo thứ tự: chưa bật, bị chặn, cần đồng ý lại, tạm ngừng, đang gửi. */
export async function alertEmailStateOf(
  userId: string,
  row: Pick<AlertRow, "email" | "consentHash" | "consentAt">,
  gate: JobAlertGate,
): Promise<AlertEmailState> {
  if (!row.email) return "off";
  const block = await alertBlockFor(userId, row.consentAt);
  if (block) return block;
  if (!gate.open || !gate.email) return "paused";
  return row.consentHash === gate.consent.hash ? "on" : "reconsent";
}

/** Tiêu chí theo dõi của chính người này kèm tình trạng email, hoặc null khi chưa đặt. */
export async function loadJobAlert(userId: string, gate: JobAlertGate) {
  const row = await db.collaboratorJobAlert.findUnique({ where: { collaboratorId: userId }, select: ALERT_SELECT });
  if (!row) return null;
  return {
    criteria: criteriaOf(row),
    email: row.email,
    emailState: await alertEmailStateOf(userId, row, gate),
    updatedAt: row.updatedAt,
  };
}

const JOB_SELECT = {
  plan: true,
  feeVnd: true,
  openedAt: true,
  replacementAt: true,
  affiliate: true,
  headhunt: true,
  posting: {
    select: {
      id: true,
      slug: true,
      title: true,
      salaryMin: true,
      salaryMax: true,
      provinceSlugs: true,
      fieldSlug: true,
      deadline: true,
      employer: { select: { name: true, ownerId: true } },
    },
  },
} as const;

type OpenJob = Prisma.ReferralJobGetPayload<{ select: typeof JOB_SELECT }>;

/** Việc đang mở tuyển hộ (cả hai kênh), dùng chung cho mọi người xem trong một lần chạy. Chỉ có nội dung tin công khai. */
export function loadOpenJobs(now: Date): Promise<OpenJob[]> {
  return db.referralJob.findMany({
    where: {
      closedAt: null,
      OR: [{ affiliate: true }, { headhunt: true }],
      posting: { status: "PUBLISHED", OR: [{ deadline: null }, { deadline: { gt: now } }] },
    },
    orderBy: { openedAt: "desc" },
    take: 300,
    select: JOB_SELECT,
  });
}

/**
 * Việc theo từng kênh cho MỘT người xem: hoa hồng theo hạng của họ, giờ mở theo hạng ở kênh Tuyển hộ (người được mời
 * đích danh không phải chờ), bỏ tin của chính doanh nghiệp họ. Kênh Tuyển hộ đang đóng thì không có dòng nào của kênh đó.
 */
export async function channelJobsFor(
  userId: string,
  jobs: readonly OpenJob[],
  gate: Extract<JobAlertGate, { open: true }>,
  now: Date,
): Promise<ChannelJob[]> {
  const [rank, invited] = await Promise.all([
    loadRank(userId, now),
    gate.headhunt
      ? db.headhuntClaim.findMany({ where: { collaboratorId: userId, source: "INVITED" }, select: { postingId: true } })
      : [],
  ]);
  const invitedIds = new Set(invited.map((c) => c.postingId));
  const out: ChannelJob[] = [];
  for (const j of jobs) {
    const { posting } = j;
    if (posting.employer.ownerId === userId) continue;
    const base = {
      postingId: posting.id,
      slug: posting.slug,
      title: posting.title,
      company: posting.employer.name,
      fieldSlug: posting.fieldSlug,
      provinceSlugs: posting.provinceSlugs,
      salaryMin: posting.salaryMin,
      salaryMax: posting.salaryMax,
      commissionVnd: commissionVnd(j.feeVnd, rank.ratePct),
      deadline: posting.deadline,
      replacement: j.replacementAt !== null,
    };
    if (j.affiliate) out.push({ ...base, channel: "affiliate", availableAt: j.openedAt });
    if (j.headhunt && gate.headhunt)
      out.push({
        ...base,
        channel: "headhunt",
        availableAt: opensAt(j, rank.tier, gate.rules, invitedIds.has(posting.id)),
      });
  }
  return out;
}

/** Việc đang mở khớp tiêu chí của một người (cho trang Theo dõi việc). */
export async function listAlertJobs(
  userId: string,
  criteria: JobAlertCriteria,
  gate: Extract<JobAlertGate, { open: true }>,
  now = new Date(),
): Promise<AlertJob[]> {
  return matchAlertJobs(await channelJobsFor(userId, await loadOpenJobs(now), gate, now), criteria, now);
}

/** Chữ chân thư của email báo việc: do mã dựng, không nằm trong mẫu quản trị viên sửa được. */
const ALERT_MAIL_TEXT = {
  reason:
    "Bạn nhận email này vì đã tự bật email báo việc mới ở mục Theo dõi việc (khu Cộng tác viên), tối đa một email mỗi ngày. Bạn có quyền từ chối nhận bất cứ lúc nào.",
  offLabel: "Tắt email báo việc",
  manageLabel: "Sửa tiêu chí theo dõi",
} as const;

/**
 * Gửi email báo việc mới (chạy mỗi ngày một lần, trong khung giờ gửi tin). Mỗi người tối đa một email mỗi lần chạy, chỉ
 * khi có việc mới mở cho họ kể từ mốc `notifiedAt` và họ đã tự bật email với đúng câu đồng ý đang dùng. Thư đi tới email
 * ĐĂNG NHẬP (địa chỉ nêu trong câu đồng ý), không dùng email liên hệ trong hồ sơ CV; địa chỉ nằm trong danh sách chặn thì
 * bỏ qua. Mốc `notifiedAt` được dời nguyên tử TRƯỚC khi gửi, kèm điều kiện email còn bật (hai lần chạy chồng nhau không
 * gửi đôi, người vừa tắt không nhận nữa); thư gửi ngay, không xếp hàng. Không có việc mới thì mốc giữ nguyên để việc mở
 * sau vẫn được báo. Email chỉ có tên việc và tên công ty của tin đang tuyển (nội dung công khai). Trả về số email đã gửi.
 */
export async function sendJobAlerts(now = new Date()): Promise<number> {
  const gate = await loadJobAlertGate();
  if (!gate.open || !gate.email) return 0;
  // Lịch chạy 9 giờ sáng; lượt chạy trễ ra ngoài khung giờ gửi tin thì bỏ, hôm sau báo gộp (mốc không đổi)
  const messaging = await getSetting("messaging");
  if (!isWithinWindow(now, messaging.windowStart, messaging.windowEnd)) return 0;
  const rows = await db.collaboratorJobAlert.findMany({
    where: {
      email: true,
      consentHash: gate.consent.hash,
      collaborator: { status: "ACTIVE", user: { status: "ACTIVE" } },
    },
    orderBy: { notifiedAt: "asc" },
    take: 1000,
    select: { collaboratorId: true, ...ALERT_SELECT },
  });
  const due = rows.filter((r) => alertDue(r.notifiedAt, now));
  if (!due.length) return 0;
  const [jobs, origin] = await Promise.all([loadOpenJobs(now), appBaseUrl()]);
  if (!jobs.length) return 0;
  const link = `${origin}${resumeHref(ALERT_PATH)}`;
  const { sendOptInEmail } = await import("@/server/messaging/send");
  let sent = 0;
  for (const row of due) {
    try {
      const user = await db.user.findUnique({
        where: { id: row.collaboratorId },
        select: { status: true, emailEnc: true, emailHash: true },
      });
      const toEmail = user?.status === "ACTIVE" ? decryptOptional(user.emailEnc) : null;
      if (!user || !toEmail) continue;
      const block = alertEmailBlock(await emailSuppression(user.emailHash), row.consentAt, USER_OPT_OUT_REASONS);
      if (block === "optout") {
        // Người dùng đã huỷ nhận email SAU khi bật mục này: coi là rút đồng ý, tắt hẳn (không tự gửi lại khi họ bật
        // lại tin giới thiệu; muốn nhận tiếp thì tự tích lại ở mục Theo dõi việc)
        await db.$transaction((tx) => stopAlertEmail(tx, row.collaboratorId, "system"));
        continue;
      }
      if (block) continue;
      const matched = matchAlertJobs(await channelJobsFor(row.collaboratorId, jobs, gate, now), criteriaOf(row), now);
      const fresh = jobsSince(matched, row.notifiedAt);
      if (!fresh.length) continue;
      const claimed = await db.collaboratorJobAlert.updateMany({
        where: {
          collaboratorId: row.collaboratorId,
          email: true,
          consentHash: gate.consent.hash,
          notifiedAt: row.notifiedAt,
        },
        data: { notifiedAt: now },
      });
      if (!claimed.count) continue;
      const result = await sendOptInEmail({
        userId: row.collaboratorId,
        toEmail,
        key: "collaborator_job_alert",
        vars: { count: String(fresh.length), jobs: alertEmailJobs(fresh), link },
        optIn: { off: alertOffUrls(origin, row.collaboratorId), manageUrl: link, ...ALERT_MAIL_TEXT },
      });
      if (result === "sent") sent++;
    } catch (e) {
      // Lỗi của một người không chặn những người còn lại; không ghi tiêu chí hay tên vào log
      console.error("[job-alert] không xử lý được một lượt báo việc:", errorSummary(e));
    }
  }
  return sent;
}
