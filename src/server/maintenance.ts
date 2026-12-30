import "server-only";
import { subMonths } from "date-fns";
import { purgeOldAnalytics } from "@/server/tracking/retention";
import { sendTransactional } from "@/server/messaging/transactional";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { audit } from "@/server/audit";
import { getSetting } from "@/server/settings";
import { notPlatformUser } from "@/server/recruiting/platform";
import { purgeOldServiceOrders } from "@/server/orders/expiry";
import { scheduleErase } from "@/server/privacy/erase";
import { OPEN_DSR } from "@/server/privacy/dsr";
import { appBaseUrl } from "@/server/mcp/url";
import { addDays, formatDate } from "@/lib/format";
import { errorSummary } from "@/lib/utils";
import { subjectRef } from "@/lib/crypto";
import { REPLACED_COOLDOWN_DAYS } from "@/lib/headhunt";
import { emptyEmployerWhere, jobRetentionCutoff, postingRetentionWhere } from "@/server/jobposting/retention";

const SLA_PREFIX = "[SLA] ";
const INACTIVE_PREFIX = "[Lưu trữ] ";
/** Trạng thái tin cảnh báo được coi là "đã báo" (skipped = tài khoản không có kênh liên hệ nào để báo). */
const WARNED_STATUSES = ["sent", "delivered", "skipped"];
/** Xoá theo lô để không khoá bảng lâu; phần còn lại xử lý ở lần chạy sau. */
const DELETE_BATCH = 5_000;
const MAX_BATCHES = 200;

/** Xoá theo lô: `findIds` trả tối đa `take` id cần xoá, `del` xoá các id đó. */
async function deleteInBatches(
  findIds: (take: number) => Promise<Array<{ id: string }>>,
  del: (ids: string[]) => Promise<{ count: number }>,
): Promise<number> {
  let total = 0;
  for (let i = 0; i < MAX_BATCHES; i++) {
    const rows = await findIds(DELETE_BATCH);
    if (!rows.length) break;
    total += (await del(rows.map((r) => r.id))).count;
    if (rows.length < DELETE_BATCH) break;
  }
  return total;
}

/**
 * Được xoá vì không hoạt động khi lần cảnh báo gần nhất (`messageLogs[0]`, đã gửi) diễn ra SAU lần hoạt động
 * cuối và cách `now` ít nhất 30 ngày. Tránh xoá ngay người từng được cảnh báo, quay lại, rồi lại không hoạt động.
 */
export function warnedBeforeDeletion(
  u: { lastLoginAt: Date | null; createdAt: Date; messageLogs: Array<{ createdAt: Date }> },
  now: Date,
): boolean {
  const warnedAt = u.messageLogs[0]?.createdAt;
  if (!warnedAt) return false;
  const lastActive = u.lastLoginAt ?? u.createdAt;
  return warnedAt > lastActive && warnedAt <= addDays(now, -30);
}

/**
 * Bảo trì hằng ngày (02:15 giờ VN):
 * 1. Xoá IP/user agent khỏi nhật ký quá hạn lưu trữ.
 * 2. Xoá nhật ký gửi tin quá hạn.
 * 3. Xoá bằng chứng đồng ý của tài khoản đã xoá sau thời hạn lưu (consentYears).
 * 4. Tài khoản không hoạt động quá retention.inactiveMonths: báo trước 30 ngày, quá hạn thì xoá.
 * 5. Nhắc yêu cầu dữ liệu sắp đến hạn / quá hạn trên ticker admin.
 * 6. MCP: xoá nhật ký gọi MCP quá `mcp.logRetentionDays`, xoá mã OTP cũ hơn 7 ngày.
 * 7. Nhập liệu AI: xoá văn bản nguồn thô + bản nháp chưa duyệt/từ chối quá `knowledge.rawRetentionDays`.
 * 8. Nhu cầu tìm việc (Kết nối AI): xoá JobInterest không tra cứu lại quá `mcp.interestRetentionDays`, bỏ
 *    `jobSeekingAt` cũ hơn mốc đó.
 * 9. Tin tuyển dụng: xoá hẳn tin đã đóng / bị từ chối quá `jobs.retentionDays` (tính từ lúc đóng / từ chối) và tin
 *    hết hạn hiển thị quá số ngày đó (logo, hồ sơ ứng tuyển và bản PDF xoá theo), rồi xoá công ty không còn tin. Tin chờ
 *    duyệt cũng bị xoá khi lần gửi hoặc sửa cuối đã quá số ngày đó; `retentionDays` ≤ 0 thì bỏ qua bước này.
 * 10. Số CCCD của chủ hộ kinh doanh chưa được xử lý quá `identity.householdMaxDays` ngày kể từ lúc gửi: xoá số (giữ mã
 *    băm một chiều và hồ sơ; người đăng nhập lại số khi gửi xác minh lại).
 * 12. Ảnh trang công ty tải lên quá 1 ngày mà không nằm trong bản nháp hay bản đang hiển thị: xoá.
 * 11. Đơn đặt tuyển dụng khu công nghiệp quá hạn ghi trên đơn (`recruiting.orderRetentionDays` lúc gửi): xoá hẳn.
 *
 * Mỗi bước độc lập: lỗi một bước không chặn các bước còn lại; cuối cùng ghi AuditLog rồi mới ném lỗi
 * (job hiện "failed" trong hàng đợi). Job lập lịch không retry nên không gửi cảnh báo trùng.
 */
export async function dailyMaintenance(): Promise<void> {
  const r = await getSetting("retention");
  const now = new Date();
  const failures: string[] = [];
  const step = async <T>(name: string, fallback: T, fn: () => Promise<T>): Promise<T> => {
    try {
      return await fn();
    } catch (e) {
      failures.push(name);
      console.error(`[maintenance] ${name}`, errorSummary(e));
      return fallback;
    }
  };

  // date-fns subMonths: 31/3 - 1 tháng = 28|29/2 (setUTCMonth sẽ tràn sang 3/3)
  const securityCut = subMonths(now, r.securityLogMonths);
  const auditIpScrubbed = await step("audit-ip", 0, async () => {
    const res = await db.auditLog.updateMany({
      where: { createdAt: { lt: securityCut }, ip: { not: null } },
      data: { ip: null },
    });
    return res.count;
  });

  const msgCut = subMonths(now, r.messageLogMonths);
  const messageLogsDeleted = await step("message-logs", 0, () =>
    deleteInBatches(
      (take) => db.messageLog.findMany({ where: { createdAt: { lt: msgCut } }, select: { id: true }, take }),
      (ids) => db.messageLog.deleteMany({ where: { id: { in: ids } } }),
    ),
  );

  const consentCut = subMonths(now, r.consentYears * 12);
  const consentsDeleted = await step("consent-delete", 0, async () => {
    const res = await db.consentRecord.deleteMany({ where: { userId: null, createdAt: { lt: consentCut } } });
    return res.count;
  });
  const consentsScrubbed = await step("consent-scrub", 0, async () => {
    const res = await db.consentRecord.updateMany({
      where: { createdAt: { lt: consentCut }, OR: [{ ip: { not: null } }, { userAgent: { not: null } }] },
      data: { ip: null, userAgent: null },
    });
    return res.count;
  });

  // Tài khoản không hoạt động (không áp dụng cho quản trị viên):
  // - còn ≤ 30 ngày tới hạn: gửi email cảnh báo (1 lần mỗi 90 ngày; lần gửi lỗi được thử lại hôm sau)
  // - quá hạn VÀ đã được cảnh báo ≥ 30 ngày trước (sau lần đăng nhập cuối): xoá
  const inactiveCut = subMonths(now, r.inactiveMonths);
  const warnCut = addDays(inactiveCut, 30);
  const inactiveBefore = (d: Date) => ({
    status: "ACTIVE" as const,
    // Chủ tin hệ thống không bao giờ đăng nhập: xoá nó là xoá mọi tin và hồ sơ sharejob.vn đang nhận thay
    ...notPlatformUser(),
    admin: null,
    // Còn hoa hồng chưa nhận hoặc yêu cầu rút đang chờ thì hệ thống không tự xoá: xoá là mất nơi nhận các khoản đó
    // (người dùng tự xoá thì vẫn được). Chính sách bảo mật mục 7 nêu ngoại lệ này.
    withdrawals: { none: { status: "PENDING" as const } },
    placements: { none: { milestones: { some: { paidAt: null, cancelledAt: null, payoutVnd: { gt: 0 } } } } },
    OR: [{ lastLoginAt: { lt: d } }, { lastLoginAt: null, createdAt: { lt: d } }],
  });
  const soon = await step("inactive-warn", 0, async () => {
    const toWarn = await db.user.findMany({
      where: {
        ...inactiveBefore(warnCut),
        messageLogs: {
          none: { templateKey: "inactive_warning", createdAt: { gte: addDays(now, -90) }, status: { not: "failed" } },
        },
      },
      select: { id: true },
      take: 500,
    });
    const deleteDate = formatDate(addDays(now, 30));
    const link = `${await appBaseUrl()}/dang-nhap`;
    for (const u of toWarn) {
      try {
        await sendTransactional(u.id, "inactive_warning", { deleteDate, link });
      } catch (e) {
        console.error("[maintenance] inactive warning", errorSummary(e));
      }
    }
    return toWarn.length;
  });

  const inactiveErased = await step("inactive-erase", 0, async () => {
    const warned = { templateKey: "inactive_warning", status: { in: WARNED_STATUSES } };
    const candidates = await db.user.findMany({
      where: {
        ...inactiveBefore(inactiveCut),
        messageLogs: { some: { ...warned, createdAt: { lt: addDays(now, -30) } } },
      },
      select: {
        id: true,
        lastLoginAt: true,
        createdAt: true,
        messageLogs: { where: warned, orderBy: { createdAt: "desc" }, take: 1, select: { createdAt: true } },
      },
      take: 500,
    });
    let erased = 0;
    for (const u of candidates) {
      if (!warnedBeforeDeletion(u, now)) continue;
      try {
        await scheduleErase(u.id, { reason: "inactive", actorId: null });
        erased++;
      } catch (e) {
        console.error("[maintenance] inactive erase", errorSummary(e));
      }
    }
    return erased;
  });

  const analyticsPurged = await step("analytics", 0, () => purgeOldAnalytics(now));
  const mcp = await purgeMcpData(now);
  const knowledge = await purgeKnowledgeSources(now);
  // Nhu cầu tìm việc (Kết nối AI): xoá mục không tra cứu lại quá mcp.interestRetentionDays, bỏ jobSeekingAt cũ
  const interest = await step("job-interest", { interests: 0, users: 0 }, async () => {
    const [{ purgeStaleJobInterest }, cfg] = await Promise.all([
      import("@/server/candidates/interest"),
      getSetting("mcp"),
    ]);
    return purgeStaleJobInterest(cfg.interestRetentionDays, now);
  });
  // Trang công ty không hiển thị (nháp, bị trả về, mất xác minh) của doanh nghiệp hết tin: xoá theo cùng thời hạn. Chạy
  // trước bước tin tuyển dụng vì công ty còn trang thì chưa bị xoá.
  const companyPagesDeleted = await step("company-pages", 0, async () => {
    const { purgeHiddenCompanyPages } = await import("@/server/company/cleanup");
    return purgeHiddenCompanyPages(now, (await getSetting("jobs")).retentionDays);
  });
  // Tin tuyển dụng đã đóng / bị từ chối / hết hạn quá jobs.retentionDays: xoá hẳn (logo xoá theo qua khoá ngoại)
  const jobPostings = await step("job-postings", { postings: 0, employers: 0 }, async () =>
    purgeOldJobPostings(now, (await getSetting("jobs")).retentionDays),
  );
  // Ảnh trang công ty đã tải lên mà không bản nào dùng (chọn xong rồi bỏ, không bấm lưu)
  const companyImagesDeleted = await step("company-images", 0, async () => {
    const { purgeUnusedCompanyImages } = await import("@/server/company/cleanup");
    return purgeUnusedCompanyImages(now);
  });
  // Ảnh cẩm nang tải lên quá 30 ngày mà không bài nào dùng
  const handbookImagesDeleted = await step("handbook-images", 0, async () => {
    const { purgeUnusedHandbookImages } = await import("@/server/handbook/images");
    return purgeUnusedHandbookImages(now);
  });
  // Đơn đặt khu công nghiệp quá hạn ghi lúc gửi: xoá (kèm thông tin liên hệ)
  const serviceOrdersDeleted = await step("service-orders", 0, async () => purgeOldServiceOrders(now));
  // Email nhắc người đăng khi tin sắp hết hạn (jobs.expiryNoticeDays; 0 = tắt)
  const expiryNotices = await step("job-expiry-notices", 0, async () => {
    const { sendExpiryNotices } = await import("@/server/jobposting/expiry");
    return sendExpiryNotices(now, (await getSetting("jobs")).expiryNoticeDays);
  });
  // Email nhắc ứng viên trước giờ phỏng vấn (theo jobs.applicationNotifyCandidate)
  const interviewReminders = await step("interview-reminders", 0, async () => {
    const { sendInterviewReminders } = await import("@/server/jobapply/reminders");
    return sendInterviewReminders(now);
  });
  // Nhắc người đăng về hồ sơ quá jobs.employerReminderHours giờ chưa được trả lời (0 = tắt)
  const pendingReminders = await step("employer-pending-reminders", 0, async () => {
    const { sendPendingReminders } = await import("@/server/jobapply/pending-reminders");
    return sendPendingReminders(now);
  });
  // Hồ sơ quá jobs.staffEscalateHours giờ vẫn chưa được trả lời: báo nhân viên nhắc doanh nghiệp (0 = tắt)
  const overdueAlerts = await step("application-overdue", 0, async () => {
    const { alertStaffOfOverdue } = await import("@/server/jobapply/overdue");
    return alertStaffOfOverdue(now);
  });
  // Hạng cộng tác viên: lên ngay, xuống sau collaborator.graceDays ngày
  const ranksUpdated = await step("collaborator-rank", 0, async () => {
    const { updateHeldRanks } = await import("@/server/collaborator/rank");
    return updateHeldRanks(now);
  });
  // Kênh Tuyển hộ: xoá lời mời không thành, chuyển hồ sơ đang giữ mà không còn người giới thiệu, nhắc hồ sơ chờ duyệt quá hạn
  const headhuntInvitesDeleted = await step("headhunt", 0, async () => {
    const [{ purgeInvites }, { releaseOrphanedApplications }, { remindStaffOfReviews }] = await Promise.all([
      import("@/server/collaborator/invite"),
      import("@/server/collaborator/release"),
      import("@/server/collaborator/notify"),
    ]);
    await releaseOrphanedApplications(now);
    await remindStaffOfReviews(now);
    // Mã băm của người đã đi làm chỉ phục vụ quy tắc không giới thiệu lại
    await db.placement.updateMany({
      where: {
        candidateRef: { not: null },
        startDate: { lt: new Date(now.getTime() - REPLACED_COOLDOWN_DAYS * 86_400_000) },
      },
      data: { candidateRef: null },
    });
    return purgeInvites(now);
  });
  // Số CCCD của chủ hộ kinh doanh chờ xử lý quá hạn: xoá số, giữ hồ sơ
  const idNumbersExpired = await step("identity-expiry", 0, async () => {
    const cfg = await getSetting("identity");
    return (
      (await purgeExpiredIdNumbers(now, cfg.householdMaxDays)) +
      (await purgeExpiredCollaboratorIdentities(now, cfg.collaboratorMaxMonths))
    );
  });
  // Kho ứng viên: lần đồng ý quá hạn thì hồ sơ ra khỏi kho
  const talentPoolExpired = await step("talent-pool-expiry", 0, async () => {
    const { purgeExpiredTalentPool } = await import("@/server/talentpool/core");
    return purgeExpiredTalentPool(now);
  });
  // Hồ sơ đầy đủ chưa có nhãn phân loại (lưu từ trước khi có việc phân loại): ghi nhãn bằng cùng quy tắc với lúc lưu
  await step("profile-classify", 0, async () => {
    const { classifyPendingProfiles } = await import("@/server/profile/classify");
    return classifyPendingProfiles();
  });
  // Tin "đang gửi" bị kẹt quá lâu (worker chết giữa chừng) → đánh dấu lỗi, không tự gửi lại (tránh gửi trùng)
  const stuckSendingFailed = await step("stuck-sending", 0, async () => {
    const { failStuckSending } = await import("@/server/messaging/send");
    return failStuckSending(now);
  });

  // Ticker cảnh báo cho admin - thay thế cảnh báo tự động cũ (xoá + tạo trong 1 transaction)
  const dsr = await step("admin-ticker", { overdue: 0, dueSoon: 0 }, async () => {
    const open = await db.dataSubjectRequest.findMany({
      where: { status: { in: OPEN_DSR } },
      select: { dueAt: true, extendedDueAt: true, acknowledgedAt: true, acknowledgeDue: true },
    });
    const in3 = addDays(now, 3);
    const overdue = open.filter((d) => (d.extendedDueAt ?? d.dueAt) < now).length;
    const dueSoon = open.filter((d) => {
      const due = d.extendedDueAt ?? d.dueAt;
      return due >= now && due <= in3;
    }).length;
    const ackLate = open.filter((d) => !d.acknowledgedAt && d.acknowledgeDue < now).length;
    const parts = [
      overdue ? `${overdue} yêu cầu dữ liệu quá hạn` : null,
      ackLate ? `${ackLate} yêu cầu chưa phản hồi đúng hạn 2 ngày làm việc` : null,
      dueSoon ? `${dueSoon} yêu cầu đến hạn trong 3 ngày` : null,
    ].filter(Boolean);
    const fresh: Prisma.AnnouncementCreateInput[] = [];
    if (parts.length) fresh.push({ title: `${SLA_PREFIX}${parts.join(" · ")}`, level: "warning", audience: "ADMIN" });
    if (soon > 0)
      fresh.push({
        title: `${INACTIVE_PREFIX}${soon} tài khoản sẽ bị xoá trong 30 ngày tới do không hoạt động`,
        level: "info",
        audience: "ADMIN",
      });
    await db.$transaction([
      db.announcement.deleteMany({
        where: {
          audience: "ADMIN",
          OR: [{ title: { startsWith: SLA_PREFIX } }, { title: { startsWith: INACTIVE_PREFIX } }],
        },
      }),
      ...fresh.map((data) => db.announcement.create({ data })),
    ]);
    return { overdue, dueSoon };
  });

  await audit({
    actorLabel: "system",
    action: "maintenance.daily",
    ip: null,
    meta: {
      auditIpScrubbed,
      messageLogsDeleted,
      consentsDeleted,
      consentsScrubbed,
      inactiveErased,
      inactiveSoon: soon,
      analyticsPurged,
      mcpLogsDeleted: mcp.logsDeleted,
      verificationCodesDeleted: mcp.codesDeleted,
      knowledgeSourcesScrubbed: knowledge.sourcesScrubbed,
      knowledgeDraftsDeleted: knowledge.draftsDeleted,
      jobInterestsDeleted: interest.interests,
      jobSeekingCleared: interest.users,
      stuckSendingFailed,
      jobPostingsDeleted: jobPostings.postings,
      jobEmployersDeleted: jobPostings.employers,
      serviceOrdersDeleted,
      companyPagesDeleted,
      companyImagesDeleted,
      handbookImagesDeleted,
      idNumbersExpired,
      talentPoolExpired,
      expiryNotices,
      interviewReminders,
      pendingReminders,
      overdueAlerts,
      headhuntInvitesDeleted,
      ranksUpdated,
      dsrOverdue: dsr.overdue,
      dsrDueSoon: dsr.dueSoon,
      ...(failures.length ? { failedSteps: failures } : {}),
    },
  });
  if (failures.length) throw new Error(`Bảo trì lỗi ở bước: ${failures.join(", ")}`);
}

/**
 * Xoá số CCCD của chủ hộ kinh doanh chưa được xử lý khi quá hạn (quản trị viên xử lý thì số đã bị xoá ngay lúc đó). Hạn là
 * `idExpiresAt` = lúc gửi + số ngày người dùng đã đọc trong câu đồng ý - đổi cài đặt về sau không kéo dài hạn đã hứa. Hồ sơ cũ
 * chưa có `idExpiresAt` thì tính theo `idSubmittedAt` và `maxDays` hiện hành. Xoá cả số lẫn mã băm và dấu vết gửi (hồ sơ
 * không còn gì để đối chiếu); hồ sơ, trạng thái giữ nguyên - người đăng nhập lại số khi gửi xác minh lại.
 */
export async function purgeExpiredIdNumbers(now: Date, maxDays: number): Promise<number> {
  const cut = addDays(now, -maxDays);
  const res = await db.employer.updateMany({
    where: {
      idNumberEnc: { not: null },
      OR: [
        { idExpiresAt: { lt: now } },
        { idExpiresAt: null, OR: [{ idSubmittedAt: { lt: cut } }, { idSubmittedAt: null }] },
      ],
    },
    data: { idNumberEnc: null, idHash: null, idSubmittedAt: null, idExpiresAt: null },
  });
  return res.count;
}

/**
 * Xoá họ tên và số CCCD của cộng tác viên đã lưu quá `maxMonths` tháng (thời hạn nêu trong câu đồng ý). Mỗi người bị xoá có
 * một bản ghi rút đồng ý kênh "system" để bằng chứng không dừng ở "đã đồng ý".
 */
export async function purgeExpiredCollaboratorIdentities(now: Date, maxMonths: number): Promise<number> {
  const cut = subMonths(now, maxMonths);
  const expired = await db.collaboratorIdentity.findMany({
    where: { submittedAt: { lt: cut } },
    select: { userId: true },
  });
  if (expired.length === 0) return 0;
  const ids = expired.map((e) => e.userId);
  await db.$transaction([
    db.collaboratorIdentity.deleteMany({ where: { userId: { in: ids } } }),
    db.consentRecord.createMany({
      data: ids.map((userId) => ({
        userId,
        subjectRef: subjectRef(userId),
        type: "COLLABORATOR_ID" as const,
        granted: false,
        refId: "collaborator",
        channel: "system",
      })),
    }),
  ]);
  return ids.length;
}

/**
 * Xoá hẳn tin tuyển dụng quá hạn lưu (xem `postingRetentionWhere`), logo xoá theo qua khoá ngoại ON DELETE CASCADE,
 * rồi xoá công ty không còn tin nào. `retentionDays` ≤ 0 = tắt, không xoá gì.
 */
export async function purgeOldJobPostings(
  now: Date,
  retentionDays: number,
): Promise<{ postings: number; employers: number }> {
  const cut = jobRetentionCutoff(now, retentionDays);
  if (!cut) return { postings: 0, employers: 0 };
  const where = postingRetentionWhere(cut);
  const postings = await deleteInBatches(
    (take) => db.jobPosting.findMany({ where, select: { id: true }, take }),
    (ids) => db.jobPosting.deleteMany({ where: { id: { in: ids } } }),
  );
  const employers = await db.employer.deleteMany({ where: emptyEmployerWhere(now, cut) });
  return { postings, employers: employers.count };
}

/**
 * Dọn dữ liệu MCP. Mỗi bước bọc try/catch riêng để lỗi một bước không chặn phần bảo trì còn lại.
 * Khoá ACTIVE đã quá `expiresAt` được giữ nguyên (resolveKey đã chặn, Admin hiển thị "Hết hạn").
 */
async function purgeMcpData(now: Date): Promise<{ logsDeleted: number; codesDeleted: number }> {
  let logsDeleted = 0;
  let codesDeleted = 0;
  try {
    const cfg = await getSetting("mcp");
    const cut = addDays(now, -cfg.logRetentionDays);
    logsDeleted = await deleteInBatches(
      (take) => db.mcpUsageLog.findMany({ where: { createdAt: { lt: cut } }, select: { id: true }, take }),
      (ids) => db.mcpUsageLog.deleteMany({ where: { id: { in: ids } } }),
    );
  } catch (e) {
    console.error("[maintenance] mcp logs", e instanceof Error ? e.message : "unknown");
  }
  try {
    const r = await db.verificationCode.deleteMany({ where: { createdAt: { lt: addDays(now, -7) } } });
    codesDeleted = r.count;
  } catch (e) {
    console.error("[maintenance] verification codes", e instanceof Error ? e.message : "unknown");
  }
  return { logsDeleted, codesDeleted };
}

/**
 * Nhập liệu AI: quá `knowledge.rawRetentionDays` kể từ khi xử lý (hoặc từ lúc tạo nếu chưa xử lý xong)
 * → xoá văn bản nguồn thô, tên file, ghi chú của AI (giữ tiêu đề, URL, loại nguồn để truy vết);
 * xoá bản nháp chưa duyệt / bị từ chối cũ hơn mốc. Bản nháp đã duyệt giữ lại (lịch sử biên tập).
 */
async function purgeKnowledgeSources(now: Date): Promise<{ sourcesScrubbed: number; draftsDeleted: number }> {
  let sourcesScrubbed = 0;
  let draftsDeleted = 0;
  try {
    const cfg = await getSetting("knowledge");
    const cut = addDays(now, -cfg.rawRetentionDays);
    const old = await db.knowledgeSource.findMany({
      where: {
        NOT: { rawText: "" },
        OR: [{ processedAt: { lt: cut } }, { processedAt: null, createdAt: { lt: cut } }],
      },
      select: { id: true, hint: true },
      take: 1000,
    });
    for (const s of old) {
      const hint =
        s.hint && typeof s.hint === "object" && !Array.isArray(s.hint)
          ? { ...(s.hint as Record<string, unknown>) }
          : null;
      if (hint && hint.result && typeof hint.result === "object") {
        hint.result = { ...(hint.result as Record<string, unknown>), notes: "" };
      }
      await db.knowledgeSource.update({
        where: { id: s.id },
        data: { rawText: "", fileName: null, ...(hint ? { hint: hint as Prisma.InputJsonValue } : {}) },
      });
      sourcesScrubbed++;
    }
    const r = await db.knowledgeDraft.deleteMany({
      where: { status: { in: ["PENDING", "REJECTED"] }, createdAt: { lt: cut } },
    });
    draftsDeleted = r.count;
  } catch (e) {
    console.error("[maintenance] knowledge sources", e instanceof Error ? e.message : "unknown");
  }
  return { sourcesScrubbed, draftsDeleted };
}
