import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { wipeReferralTrace } from "@/server/collaborator/trace";
import { readCvTitle } from "./title";
import { ActionError } from "@/lib/action";
import { decryptOptional } from "@/lib/crypto";
import { startOfVnDay } from "@/lib/format";
import { parseOfferStored, parseScreening, type Offer, type ScreeningItem } from "@/lib/hiring";
import type { ApplicationStatusKey } from "@/lib/job-application";
import { getPublishedDoc, recordConsent } from "@/server/legal";

/**
 * Đọc/ghi hồ sơ ứng tuyển. Mọi hàm nhận `userId` chỉ chạm hồ sơ của chính người đó.
 * Người gọi (action, trang, route) chịu trách nhiệm kiểm tra đăng nhập và validate.
 * Không có AI trong luồng này.
 */

export type ApplyTarget = {
  id: string;
  slug: string;
  title: string;
  status: string;
  deadline: Date | null;
  acceptApplications: boolean;
  companyName: string;
  ownerId: string;
  ownerStatus: string;
  /** Doanh nghiệp đăng tin đã được quản trị viên xác minh */
  employerVerified: boolean;
  /** Câu hỏi sàng lọc của tin */
  screeningQuestions?: string[];
  /** sharejob.vn nhận hồ sơ thay doanh nghiệp chưa có tài khoản */
  managed?: boolean;
};

/** Tin để nộp hồ sơ (theo slug) cùng thông tin cần cho `canApply`. Chưa kiểm tra tin có đang hiển thị hay không. */
export async function getApplyTarget(slug: string): Promise<ApplyTarget | null> {
  const row = await db.jobPosting.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      title: true,
      status: true,
      deadline: true,
      acceptApplications: true,
      screeningQuestions: true,
      employer: {
        select: { name: true, ownerId: true, verifiedAt: true, managed: true, owner: { select: { status: true } } },
      },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    status: row.status,
    deadline: row.deadline,
    acceptApplications: row.acceptApplications,
    companyName: row.employer.name,
    ownerId: row.employer.ownerId,
    ownerStatus: row.employer.owner.status,
    employerVerified: row.employer.verifiedAt !== null,
    screeningQuestions: row.screeningQuestions ?? [],
    managed: row.employer.managed,
  };
}

export type CvOption = { id: string; title: string; templateName: string | null; createdAt: Date };

/** CV đã tạo xong (READY) của ứng viên, mới nhất trước - danh sách để chọn khi nộp hồ sơ. */
export async function listReadyCvs(userId: string): Promise<CvOption[]> {
  const rows = await db.cvDocument.findMany({
    where: { userId, status: "READY" },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: { id: true, title: true, createdAt: true, template: { select: { name: true } } },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    templateName: r.template?.name ?? null,
    createdAt: r.createdAt,
  }));
}

/** Hồ sơ của ứng viên cho một tin (kể cả đã rút) - để biết đã nộp chưa. */
export async function getOwnApplicationFor(userId: string, postingId: string) {
  const row = await db.jobApplication.findUnique({
    where: { postingId_applicantId: { postingId, applicantId: userId } },
    select: { id: true, status: true, cvTitle: true, fromUpload: true, createdAt: true, statusAt: true },
  });
  return row && { ...row, cvTitle: readCvTitle(row.cvTitle, row.fromUpload) };
}

export type OwnApplication = {
  /** Tin do sharejob.vn nhận hồ sơ thay doanh nghiệp */
  managed: boolean;
  /** Tên cộng tác viên đang được thấy trạng thái hồ sơ này (ứng viên đã đồng ý và chưa rút) */
  referrerName: string | null;
  id: string;
  status: ApplicationStatusKey;
  /** Rỗng khi hồ sơ đã rút (tên CV bị xoá cùng bản PDF); là tên tệp khi `fromUpload` */
  cvTitle: string;
  fromUpload: boolean;
  message: string | null;
  /** Ghi chú của doanh nghiệp về trạng thái */
  statusNote: string | null;
  /** Lịch phỏng vấn do doanh nghiệp đặt (chỉ khi đang "Mời phỏng vấn") */
  interviewAt: Date | null;
  interviewPlace: string | null;
  interviewRound: number | null;
  /**
   * Hồ sơ tuyển hộ sharejob.vn chưa chuyển cho nhà tuyển dụng: "waiting" = đang xem lời giới thiệu, "declined" = chưa
   * chuyển (lý do ở `rejectReason`, ứng viên vẫn nộp trực tiếp được). null = nhà tuyển dụng đã nhận hồ sơ.
   */
  held: "waiting" | "declined" | null;
  /** Người giới thiệu theo kênh Tuyển hộ (thấy từng vòng) thay vì link chia sẻ */
  headhunt: boolean;
  /** Câu hỏi sàng lọc và câu trả lời bạn đã gửi */
  screening: ScreeningItem[];
  /** Lý do "Chưa phù hợp" doanh nghiệp đã chọn */
  rejectReason: string | null;
  /** Lương đề nghị và ngày đi làm doanh nghiệp ghi nhận */
  offer: Offer | null;
  createdAt: Date;
  statusAt: Date;
  /** Còn bản PDF đã gửi để xem (hồ sơ đã rút thì không còn) */
  hasFile: boolean;
  /** Lần đầu doanh nghiệp mở xem CV (null = chưa xem) */
  viewedAt: Date | null;
  /** Số lần doanh nghiệp tải CV về máy */
  downloads: number;
  /** Mã tin, để tra thời gian phản hồi thường gặp của nhà tuyển dụng */
  postingId: string;
  posting: { slug: string; title: string; company: string; visible: boolean };
};

/** Hồ sơ đã nộp của ứng viên, mới nhất trước. Không đọc dữ liệu PDF - chỉ biết có hay không. */
export async function listOwnApplications(userId: string, now: Date = new Date()): Promise<OwnApplication[]> {
  const rows = await db.jobApplication.findMany({
    where: { applicantId: userId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      postingId: true,
      status: true,
      cvTitle: true,
      fromUpload: true,
      postingTitle: true,
      companyName: true,
      messageEnc: true,
      statusNoteEnc: true,
      interviewAt: true,
      interviewPlaceEnc: true,
      interviewRound: true,
      heldAt: true,
      screeningEnc: true,
      rejectReasonEnc: true,
      offerEnc: true,
      createdAt: true,
      statusAt: true,
      file: { select: { applicationId: true } },
      viewedAt: true,
      _count: { select: { accesses: { where: { kind: "DOWNLOAD" } } } },
      referral: { select: { kind: true, revokedAt: true, collaborator: { select: { displayNameEnc: true } } } },
      posting: {
        select: {
          slug: true,
          title: true,
          status: true,
          deadline: true,
          employer: { select: { name: true, managed: true, owner: { select: { status: true } } } },
        },
      },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    postingId: r.postingId,
    status: r.status,
    cvTitle: readCvTitle(r.cvTitle, r.fromUpload),
    fromUpload: r.fromUpload,
    message: decryptOptional(r.messageEnc),
    statusNote: decryptOptional(r.statusNoteEnc),
    interviewAt: r.interviewAt,
    interviewPlace: decryptOptional(r.interviewPlaceEnc),
    interviewRound: r.interviewRound ?? null,
    held: r.heldAt && r.status !== "WITHDRAWN" ? (r.rejectReasonEnc ? "declined" : "waiting") : null,
    headhunt: r.referral?.kind === "HEADHUNT",
    screening: parseScreening(decryptOptional(r.screeningEnc)),
    rejectReason: decryptOptional(r.rejectReasonEnc),
    offer: parseOfferStored(decryptOptional(r.offerEnc)),
    createdAt: r.createdAt,
    statusAt: r.statusAt,
    hasFile: r.file !== null,
    viewedAt: r.viewedAt,
    downloads: r._count.accesses,
    referrerName: r.referral && !r.referral.revokedAt ? decryptOptional(r.referral.collaborator.displayNameEnc) : null,
    managed: r.posting.employer.managed,
    posting: {
      slug: r.posting.slug,
      // Tên tin và công ty tại lúc ứng viên đồng ý (người nhận), không đổi theo các lần sửa tin sau đó
      title: r.postingTitle || r.posting.title,
      company: r.companyName || r.posting.employer.name,
      visible:
        r.posting.status === "PUBLISHED" &&
        r.posting.deadline !== null &&
        r.posting.deadline > now &&
        r.posting.employer.owner.status === "ACTIVE",
    },
  }));
}

/** Số hồ sơ ứng viên đã nộp từ 0 giờ hôm nay (giờ Việt Nam) - cùng với bộ đếm tần suất để chặn nộp tràn lan. */
export function countApplicationsToday(userId: string, now: Date = new Date()): Promise<number> {
  return db.jobApplication.count({ where: { applicantId: userId, createdAt: { gte: startOfVnDay(now) } } });
}

/**
 * Hồ sơ kèm bản PDF mã hoá, chỉ để route tải file; người gọi phải kiểm tra quyền xem bằng `applicationViewerRole`
 * (kèm thông tin chủ tin và xác minh doanh nghiệp lấy ở đây).
 */
export async function getApplicationWithFile(id: string) {
  const row = await db.jobApplication.findUnique({
    where: { id },
    select: {
      id: true,
      applicantId: true,
      status: true,
      heldAt: true,
      cvTitle: true,
      fromUpload: true,
      applicant: { select: { status: true } },
      file: { select: { dataEnc: true } },
      posting: {
        select: {
          id: true,
          employer: { select: { ownerId: true, verifiedAt: true, managed: true, owner: { select: { status: true } } } },
        },
      },
    },
  });
  return row && { ...row, cvTitle: readCvTitle(row.cvTitle, row.fromUpload) };
}

const isUniqueViolation = (e: unknown) =>
  typeof e === "object" && e !== null && "code" in e && (e as { code?: unknown }).code === "P2002";

const ALREADY_APPLIED = "Bạn đã nộp hồ sơ cho tin này rồi. Bạn xem trạng thái ở mục Việc đã ứng tuyển nhé.";

/**
 * Lưu hồ sơ trong MỘT giao dịch: hồ sơ + bản PDF + bằng chứng đồng ý (ConsentRecord APPLICATION_SHARE) cùng thành
 * công hoặc cùng không có gì. Bằng chứng: mã băm câu đồng ý (`consentHash`, cũng là contentHash của ConsentRecord), tên tin
 * và tên công ty tại lúc đồng ý, chủ tài khoản đăng tin lúc đó (`recipientId`), phiên bản Điều khoản và Chính sách bảo mật;
 * ConsentRecord.refId = mã hồ sơ. Hồ sơ đã rút được nộp lại (dùng lại dòng cũ: về "Đã nộp", xoá ghi chú và lần xem cũ,
 * `createdAt` thành lúc nộp lại, nhật ký mở/tải của lần nộp trước bị xoá). Hồ sơ còn hiệu lực thì không nộp lần hai.
 */
export async function saveApplication(input: {
  userId: string;
  postingId: string;
  /** null khi nộp bằng tệp tải lên */
  cvId: string | null;
  /** Tên CV; khi `fromUpload` là tên tệp ĐÃ MÃ HOÁ */
  cvTitle: string;
  fromUpload: boolean;
  messageEnc: string | null;
  /** Họ tên ghi trên CV (mã hoá), để doanh nghiệp nhận ra hồ sơ trong danh sách */
  applicantNameEnc: string | null;
  /** Câu hỏi và câu trả lời sàng lọc (JSON mã hoá) */
  screeningEnc?: string | null;
  fileEnc: string;
  postingTitle: string;
  companyName: string;
  recipientId: string;
  /** SHA-256 (hex) của câu đồng ý đã hiển thị cho ứng viên */
  consentHash: string;
  termsVersion: string;
  privacyVersion: string;
  now: Date;
  /** true = hồ sơ tuyển hộ phải chờ sharejob.vn duyệt: nhà tuyển dụng chưa thấy ở bất kỳ đâu */
  held?: boolean;
  /** Phần ghi thêm phải thành công cùng hồ sơ (người giới thiệu của kênh Tuyển hộ); ném lỗi thì không lưu gì */
  attach?: (tx: Prisma.TransactionClient, applicationId: string) => Promise<void>;
}): Promise<{ id: string; resubmitted: boolean }> {
  const { userId, postingId, now } = input;
  try {
    return await db.$transaction(
      async (tx) => {
        const existing = await tx.jobApplication.findUnique({
          where: { postingId_applicantId: { postingId, applicantId: userId } },
          select: { id: true, status: true },
        });
        if (existing && existing.status !== "WITHDRAWN") throw new ActionError(ALREADY_APPLIED);
        const data = {
          cvId: input.cvId,
          cvTitle: input.cvTitle,
          fromUpload: input.fromUpload,
          postingTitle: input.postingTitle,
          companyName: input.companyName,
          recipientId: input.recipientId,
          consentHash: input.consentHash,
          termsVersion: input.termsVersion,
          privacyVersion: input.privacyVersion,
          messageEnc: input.messageEnc,
          applicantNameEnc: input.applicantNameEnc,
          status: "SUBMITTED" as const,
          statusNoteEnc: null,
          interviewAt: null,
          interviewPlaceEnc: null,
          interviewRemindedAt: null,
          interviewRound: null,
          heldAt: input.held ? now : null,
          deliveredAt: null,
          screeningEnc: input.screeningEnc ?? null,
          rejectReasonEnc: null,
          offerEnc: null,
          firstResponseAt: null,
          pendingReminderAt: null,
          statusAt: now,
          viewedAt: null,
          consentAt: now,
          createdAt: now,
        };
        const app = existing
          ? await tx.jobApplication.update({ where: { id: existing.id }, data, select: { id: true } })
          : await tx.jobApplication.create({ data: { postingId, applicantId: userId, ...data }, select: { id: true } });
        // Nộp lại là một hồ sơ mới: nhật ký mở/tải của lần nộp trước (đã rút) không được gắn sang CV mới, nếu không ứng viên
        // sẽ thấy "đã tải N lần" cho một bản CV doanh nghiệp chưa hề mở
        if (existing) await tx.jobApplicationAccess.deleteMany({ where: { applicationId: app.id } });
        await tx.jobApplicationFile.upsert({
          where: { applicationId: app.id },
          create: { applicationId: app.id, dataEnc: input.fileEnc },
          update: { dataEnc: input.fileEnc, createdAt: now },
        });
        await recordConsent(
          userId,
          "APPLICATION_SHARE",
          true,
          { version: input.privacyVersion, contentHash: input.consentHash },
          tx,
          app.id,
        );
        await input.attach?.(tx, app.id);
        return { id: app.id, resubmitted: existing !== null };
      },
      { timeout: 20_000 },
    );
  } catch (e) {
    // Hai lần bấm nộp cùng lúc: lần sau chạm khoá duy nhất (postingId, applicantId)
    if (isUniqueViolation(e)) throw new ActionError(ALREADY_APPLIED);
    throw e;
  }
}

/**
 * Ứng viên rút hồ sơ, trong MỘT giao dịch: xoá bản PDF đã gửi; xoá tên CV, mã CV, lời nhắn, ghi chú của doanh nghiệp và
 * lần xem; đặt trạng thái "Đã rút"; ghi ConsentRecord APPLICATION_SHARE granted=false (refId = mã hồ sơ, phiên bản Chính
 * sách bảo mật hiện hành). Giữ lại làm bằng chứng tối thiểu: trạng thái, tên tin, tên công ty, mã băm câu đồng ý, lúc
 * đồng ý, người nhận, nhật ký doanh nghiệp đã mở xem hoặc tải. Trả mã tin để ghi nhật ký và cho biết doanh nghiệp đã
 * mở hồ sơ chưa (để báo họ xoá bản đã tải); hồ sơ không thuộc người này hoặc đã rút rồi thì báo lỗi.
 */
export async function withdrawApplication(
  userId: string,
  id: string,
  now: Date = new Date(),
): Promise<{ postingId: string; employerOpened: boolean }> {
  const app = await db.jobApplication.findFirst({
    where: { id, applicantId: userId, status: { not: "WITHDRAWN" } },
    select: { postingId: true, consentHash: true, _count: { select: { accesses: true } } },
  });
  if (!app) throw new ActionError("Không tìm thấy hồ sơ này, hoặc bạn đã rút rồi.");
  const privacy = await getPublishedDoc("PRIVACY");
  await db.$transaction(async (tx) => {
    const res = await tx.jobApplication.updateMany({
      where: { id, applicantId: userId, status: { not: "WITHDRAWN" } },
      data: {
        status: "WITHDRAWN",
        statusAt: now,
        cvTitle: "",
        cvId: null,
        messageEnc: null,
        applicantNameEnc: null,
        statusNoteEnc: null,
        interviewAt: null,
        interviewPlaceEnc: null,
        interviewRemindedAt: null,
        interviewRound: null,
        screeningEnc: null,
        rejectReasonEnc: null,
        offerEnc: null,
        firstResponseAt: null,
        viewedAt: null,
      },
    });
    if (!res.count) throw new ActionError("Không tìm thấy hồ sơ này, hoặc bạn đã rút rồi.");
    await tx.jobApplicationFile.deleteMany({ where: { applicationId: id } });
    await recordConsent(
      userId,
      "APPLICATION_SHARE",
      false,
      privacy ? { version: privacy.version, contentHash: app.consentHash } : null,
      tx,
      id,
    );
    // Rút hồ sơ thì người giới thiệu cũng không còn được thấy gì về hồ sơ này
    const shared = await tx.referral.findFirst({
      where: { applicationId: id, revokedAt: null },
      select: { consentHash: true },
    });
    if (shared) {
      await tx.referral.updateMany({ where: { applicationId: id, revokedAt: null }, data: { revokedAt: now } });
      await recordConsent(
        userId,
        "REFERRAL_SHARE",
        false,
        privacy ? { version: privacy.version, contentHash: shared.consentHash } : null,
        tx,
        id,
      );
    }
    await wipeReferralTrace(tx, id);
  });
  return { postingId: app.postingId, employerOpened: app._count.accesses > 0 };
}
