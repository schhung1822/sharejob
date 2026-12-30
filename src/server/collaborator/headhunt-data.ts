import "server-only";
import type { ReferralKind } from "@prisma/client";
import { buildMilestones, commissionVnd, payoutState, type Tier } from "@/lib/collaborator";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import {
  inviteLimit,
  inviteState,
  isQualified,
  opensAt,
  pendingCapFor,
  reviewRequiredFor,
  stepLabel,
  trackPhase,
} from "@/lib/headhunt";
import { readSchedule } from "@/lib/recruiting";
import { appBaseUrl } from "@/server/mcp/url";
import { getSetting } from "@/server/settings";
import { getCollaborator, loadRank } from "./data";

/**
 * Đọc dữ liệu kênh Tuyển hộ cho khu cộng tác viên. Mọi hàm nhận `userId` chỉ trả dữ liệu của chính người đó. Về ứng viên chỉ
 * đọc đúng những gì câu đồng ý nêu: họ tên, từng bước, vòng và giờ phỏng vấn, lý do nếu chưa phù hợp - không đọc CV, liên
 * hệ, địa điểm phỏng vấn, lời nhắn, câu trả lời sàng lọc hay mức lương đề nghị.
 */

const JOB_SELECT = {
  plan: true,
  feeVnd: true,
  schedule: true,
  openedAt: true,
  closedAt: true,
  headhunt: true,
  brief: true,
  briefAi: true,
  replacementAt: true,
} as const;

/** Lịch mốc đã thoả thuận lúc mở tuyển hộ; tin cũ chưa lưu lịch thì theo cài đặt hiện hành. */
function payoutsOf(
  job: { plan: string; feeVnd: number; schedule: unknown },
  ratePct: number,
  partner: Parameters<typeof buildFeeSchedule>[0],
) {
  const current = buildFeeSchedule(partner);
  const plan = readSchedule(job.schedule) ?? current.find((p) => p.id === job.plan) ?? current[0]!;
  return {
    planLabel: plan.name,
    payouts: buildMilestones(plan, job.feeVnd, ratePct).filter((m) => m.payoutVnd > 0),
  };
}

export async function listHeadhuntJobs(userId: string, now = new Date(), onlyId?: string) {
  const [rank, partner, cfg, rows] = await Promise.all([
    loadRank(userId, now),
    getSetting("partner"),
    getSetting("headhunt"),
    db.referralJob.findMany({
      where: {
        closedAt: null,
        headhunt: true,
        ...(onlyId ? { postingId: onlyId } : {}),
        posting: {
          status: "PUBLISHED",
          OR: [{ deadline: null }, { deadline: { gt: now } }],
          employer: { ownerId: { not: userId } },
        },
      },
      orderBy: { openedAt: "desc" },
      take: 100,
      select: {
        ...JOB_SELECT,
        posting: {
          select: {
            id: true,
            slug: true,
            title: true,
            requirements: true,
            screeningQuestions: true,
            salaryMin: true,
            salaryMax: true,
            provinceSlugs: true,
            fieldSlug: true,
            headcount: true,
            deadline: true,
            headhuntSaves: { where: { collaboratorId: userId }, select: { id: true } },
            employer: { select: { name: true, managed: true } },
            headhuntClaims: { select: { collaboratorId: true, source: true } },
            candidateInvites: {
              where: { collaboratorId: userId, status: "ACTIVE", expiresAt: { gt: now } },
              select: { id: true },
            },
            applications: {
              where: { referral: { is: { kind: "HEADHUNT", revokedAt: null } } },
              select: { status: true, referral: { select: { collaboratorId: true, stage: true, review: true } } },
            },
          },
        },
      },
    }),
  ]);
  const cap = pendingCapFor(rank.tier, cfg);
  const jobs = rows.map((r) => {
    const { posting } = r;
    const mine = posting.headhuntClaims.find((c) => c.collaboratorId === userId);
    const at = opensAt(r, rank.tier, cfg, mine?.source === "INVITED");
    const referrals = posting.applications.flatMap((a) => (a.referral ? [{ ...a.referral, status: a.status }] : []));
    const waiting = referrals.filter(
      (x) => x.collaboratorId === userId && x.review !== "REJECTED" && ["SUBMITTED", "VIEWED"].includes(x.status),
    ).length;
    const { planLabel, payouts } = payoutsOf(r, rank.ratePct, partner);
    const open = at <= now;
    return {
      postingId: posting.id,
      slug: posting.slug,
      title: posting.title,
      company: posting.employer.name,
      salaryMin: posting.salaryMin,
      salaryMax: posting.salaryMax,
      provinceSlugs: posting.provinceSlugs,
      fieldSlug: posting.fieldSlug,
      openedAt: r.openedAt,
      replacement: r.replacementAt !== null,
      saved: posting.headhuntSaves.length > 0,
      headcount: posting.headcount,
      deadline: posting.deadline,
      planLabel,
      commissionVnd: commissionVnd(r.feeVnd, rank.ratePct),
      payouts,
      open,
      opensAt: at,
      claimed: Boolean(mine),
      invited: mine?.source === "INVITED",
      collaborators: posting.headhuntClaims.length,
      submitted: referrals.length,
      qualified: referrals.filter(isQualified).length,
      myReferrals: referrals.filter((x) => x.collaboratorId === userId).length,
      load: posting.candidateInvites.length + waiting,
      cap,
      // Tin sharejob.vn nhận thay thì người nhận hồ sơ đã là sharejob.vn, không có bước duyệt riêng
      reviewed: !posting.employer.managed && reviewRequiredFor(rank.tier, cfg),
      // Chỉ đưa ghi chú và yêu cầu khi việc đã mở cho người xem
      brief: open ? r.brief : null,
      briefAi: r.briefAi,
      requirements: open ? posting.requirements : "",
      questions: open ? posting.screeningQuestions : [],
    };
  });
  return { rank, cfg, jobs };
}

export type HeadhuntJob = Awaited<ReturnType<typeof listHeadhuntJobs>>["jobs"][number];

/** Lời mời của tôi: chỉ có biệt danh tôi tự đặt, không có thông tin gì của người được mời. */
export async function listInvites(userId: string, postingId: string, now = new Date()) {
  const [origin, rows] = await Promise.all([
    appBaseUrl(),
    db.candidateInvite.findMany({
      where: { collaboratorId: userId, postingId, status: { not: "USED" } },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, code: true, labelEnc: true, status: true, expiresAt: true, createdAt: true },
    }),
  ]);
  return rows.map((r) => ({
    id: r.id,
    url: `${origin}/moi/${r.code}`,
    label: decryptOptional(r.labelEnc) ?? "Lời mời",
    state: inviteState(r, now),
    expiresAt: r.expiresAt,
    /** Còn trong thời gian được mời lại */
    renewable: inviteLimit(r.createdAt) > now,
  }));
}

/** Việc tôi từng tham gia (đã nhận, đã mời hoặc đã có người nộp), kể cả khi không còn nhận người. Không có thì null. */
export async function loadMyPosting(userId: string, postingId: string) {
  const row = await db.jobPosting.findFirst({ where: { id: postingId, ...mine(userId) }, select: MY_POSTING });
  return row && { id: row.id, title: row.title, company: row.employer.name };
}

/** Các việc tôi đang nhận mà đã dừng: tin hết hạn, đóng, gỡ, hoặc tắt kênh Tuyển hộ. `openIds` = việc còn trong chợ. */
export async function listStoppedJobs(userId: string, openIds: string[]) {
  const rows = await db.jobPosting.findMany({
    where: { id: { notIn: openIds }, headhuntClaims: { some: { collaboratorId: userId } } },
    orderBy: { updatedAt: "desc" },
    take: 50,
    select: MY_POSTING,
  });
  return rows.map((r) => ({ id: r.id, title: r.title, company: r.employer.name }));
}

/**
 * Việc đã lưu không nằm trong danh sách đang tuyển (đã dừng, hết hạn, hoặc kênh đang đóng). Việc lưu dùng chung cho hai
 * kênh: truyền `openElsewhere` (kênh còn lại) để bỏ qua việc vẫn đang mở ở kênh đó - nó hiện ở mục Đã lưu bên ấy.
 */
export async function listStoppedSaves(
  userId: string,
  openIds: string[],
  openElsewhere?: "headhunt" | "affiliate",
  now = new Date(),
) {
  const rows = await db.headhuntSave.findMany({
    where: {
      collaboratorId: userId,
      postingId: { notIn: openIds },
      ...(openElsewhere
        ? {
            NOT: {
              posting: {
                status: "PUBLISHED",
                OR: [{ deadline: null }, { deadline: { gt: now } }],
                referralJob: { is: { closedAt: null, [openElsewhere]: true } },
              },
            },
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    select: { posting: { select: MY_POSTING } },
  });
  return rows.map((r) => ({ id: r.posting.id, title: r.posting.title, company: r.posting.employer.name }));
}

const MY_POSTING = { id: true, title: true, employer: { select: { name: true } } } as const;
const mine = (userId: string) => ({
  OR: [
    { headhuntClaims: { some: { collaboratorId: userId } } },
    { candidateInvites: { some: { collaboratorId: userId } } },
    { applications: { some: { referral: { is: { collaboratorId: userId, kind: "HEADHUNT" as const } } } } },
  ],
});

const CANDIDATE_SELECT = {
  id: true,
  review: true,
  reviewReason: true,
  consentAt: true,
  placement: { select: { id: true, startDate: true } },
  application: {
    select: {
      status: true,
      statusAt: true,
      postingId: true,
      postingTitle: true,
      companyName: true,
      applicantNameEnc: true,
      interviewAt: true,
      interviewRound: true,
      rejectReasonEnc: true,
      applicant: { select: { status: true } },
    },
  },
} as const;

/** Ứng viên còn chia sẻ: chưa rút đồng ý, chưa rút hồ sơ, tài khoản còn hoạt động. */
const SHARED = {
  revokedAt: null,
  application: { status: { not: "WITHDRAWN" as const }, applicant: { status: "ACTIVE" as const } },
};

/** Đang tạm khoá hoặc chờ duyệt thì không xem được người mình giới thiệu. */
const active = async (userId: string) => (await getCollaborator(userId))?.status === "ACTIVE";

export async function listCandidates(userId: string, postingId?: string) {
  if (!(await active(userId))) return [];
  const rows = await db.referral.findMany({
    where: {
      collaboratorId: userId,
      kind: "HEADHUNT",
      ...SHARED,
      ...(postingId ? { application: { ...SHARED.application, postingId } } : {}),
    },
    orderBy: { consentAt: "desc" },
    take: 300,
    select: CANDIDATE_SELECT,
  });
  return rows.map((r) => {
    const app = r.application;
    return {
      id: r.id,
      name: decryptOptional(app.applicantNameEnc) ?? "Ứng viên",
      postingTitle: app.postingTitle,
      company: app.companyName,
      phase: trackPhase({ status: app.status, review: r.review, placed: r.placement !== null }),
      step:
        r.review === "REJECTED"
          ? stepLabel("REVIEW_REJECTED")
          : r.review === "PENDING"
            ? "Chờ sharejob.vn duyệt"
            : app.status === "SUBMITTED"
              ? "Nhà tuyển dụng chưa mở"
              : stepLabel(app.status, app.interviewRound),
      interviewAt: app.status === "INTERVIEW" ? app.interviewAt : null,
      updatedAt: app.statusAt,
      referredAt: r.consentAt,
    };
  });
}

/** Một ứng viên: dòng thời gian từng vòng và tiền gắn với từng mốc. */
export async function loadCandidate(userId: string, referralId: string, now = new Date()) {
  if (!(await active(userId))) return null;
  const row = await db.referral.findFirst({
    where: { id: referralId, collaboratorId: userId, kind: "HEADHUNT", ...SHARED },
    select: {
      ...CANDIDATE_SELECT,
      events: { orderBy: { at: "asc" }, select: { id: true, step: true, round: true, interviewAt: true, at: true } },
      invite: { select: { pitchEnc: true } },
      placement: { include: { milestones: { orderBy: { seq: "asc" } } } },
      application: {
        select: {
          ...CANDIDATE_SELECT.application.select,
          posting: { select: { slug: true, referralJob: { select: JOB_SELECT } } },
        },
      },
    },
  });
  if (!row) return null;
  const { application: app, placement } = row;
  const job = app.posting.referralJob;
  const [rank, partner] = await Promise.all([loadRank(userId, now), getSetting("partner")]);
  const estimate = !placement && job ? payoutsOf(job, rank.ratePct, partner) : null;
  return {
    id: row.id,
    name: decryptOptional(app.applicantNameEnc) ?? "Ứng viên",
    postingId: app.postingId,
    postingTitle: app.postingTitle,
    slug: app.posting.slug,
    company: app.companyName,
    review: row.review,
    phase: trackPhase({ status: app.status, review: row.review, placed: placement !== null }),
    pitch: decryptOptional(row.invite?.pitchEnc),
    reason:
      row.review === "REJECTED"
        ? row.reviewReason
        : app.status === "REJECTED"
          ? decryptOptional(app.rejectReasonEnc)
          : null,
    interviewAt: app.status === "INTERVIEW" ? app.interviewAt : null,
    events: row.events.map((e) => ({ ...e, label: stepLabel(e.step, e.round) })),
    estimate:
      estimate && job
        ? {
            commissionVnd: commissionVnd(job.feeVnd, rank.ratePct),
            ratePct: rank.ratePct,
            milestones: estimate.payouts,
          }
        : null,
    placement: placement
      ? {
          startDate: placement.startDate,
          leftAt: placement.leftAt,
          commissionVnd: commissionVnd(placement.feeVnd, placement.ratePct),
          ratePct: placement.ratePct,
          tier: placement.tier as Tier,
          milestones: placement.milestones
            .filter((m) => m.payoutVnd > 0)
            .map((m) => ({ ...m, ...payoutState(m, placement.milestones, placement.startDate, now) })),
        }
      : null,
  };
}

export type HeadhuntCandidate = NonNullable<Awaited<ReturnType<typeof loadCandidate>>>;

/** Số liệu gọn của từng kênh cho trang Tổng quan. */
export async function trackCounts(userId: string, now = new Date()) {
  const [rows, invites, links] = await Promise.all([
    db.referral.findMany({
      where: { collaboratorId: userId, ...SHARED },
      select: {
        kind: true,
        review: true,
        application: { select: { status: true } },
        placement: { select: { id: true } },
      },
    }),
    db.candidateInvite.count({ where: { collaboratorId: userId, status: "ACTIVE", expiresAt: { gt: now } } }),
    db.referralLink.aggregate({ where: { collaboratorId: userId }, _sum: { clicks: true }, _count: { _all: true } }),
  ]);
  const of = (kind: ReferralKind) => {
    const list = rows
      .filter((r) => r.kind === kind)
      .map((r) => trackPhase({ status: r.application.status, review: r.review, placed: r.placement !== null }));
    return {
      total: list.length,
      running: list.filter((p) => p !== "closed" && p !== "placed").length,
      interviewing: list.filter((p) => p === "interview").length,
      placed: list.filter((p) => p === "placed").length,
    };
  };
  return {
    headhunt: { ...of("HEADHUNT"), invites },
    affiliate: { ...of("AFFILIATE"), links: links._count._all, clicks: links._sum.clicks ?? 0 },
  };
}
