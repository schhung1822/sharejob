import "server-only";
import {
  commissionVnd,
  hasReplacement,
  payoutState,
  replacementFee,
  suggestedFeeMillion,
  withholdingVnd,
  PLAN_IDS,
} from "@/lib/collaborator";
import { decrypt, decryptOptional, maskEmail } from "@/lib/crypto";
import { db } from "@/lib/db";
import { buildFeeSchedule, type PlanId } from "@/lib/fee-schedule";
import { formatDate } from "@/lib/format";
import { isQualified, slowLevel } from "@/lib/headhunt";
import { getSetting } from "@/server/settings";

/**
 * Dữ liệu cho Admin › Cộng tác viên. Trang gọi các hàm này sau khi đã kiểm tra quyền `referrals.view`. Trả dữ liệu
 * thuần (chuỗi, số) để đưa sang component client. `seesPii` = vai trò được xem đủ thông tin ứng viên.
 */

const TAKE = 200;
/** Danh sách cộng tác viên được chia trang và tìm ở trình duyệt nên tải nhiều hơn các danh sách khác. */
export const MEMBER_LIST_MAX = 1000;
const HIDDEN = "Ẩn theo quyền xem";

export async function adminCollaborators(seesPii: boolean) {
  const rows = await db.collaborator.findMany({
    where: { user: { status: "ACTIVE" } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: MEMBER_LIST_MAX,
    select: {
      userId: true,
      status: true,
      displayNameEnc: true,
      createdAt: true,
      user: {
        select: { emailEnc: true, _count: { select: { placements: true } } },
      },
    },
  });
  const referrals = await db.referral.groupBy({
    by: ["collaboratorId"],
    where: { collaboratorId: { in: rows.map((r) => r.userId) }, revokedAt: null },
    _count: { _all: true },
  });
  return rows.map((r) => {
    const email = decrypt(r.user.emailEnc);
    return {
      userId: r.userId,
      status: r.status,
      name: decryptOptional(r.displayNameEnc) ?? "",
      email: seesPii ? email : maskEmail(email),
      joinedAt: formatDate(r.createdAt),
      referrals: referrals.find((x) => x.collaboratorId === r.userId)?._count._all ?? 0,
      placements: r.user._count.placements,
    };
  });
}

/** Lượt đi làm đã nghỉ trong bảo hành mà doanh nghiệp chọn tìm người thay thế. Không có tên người đã nghỉ. */
async function replacementsWaiting() {
  const rows = await db.placement.findMany({
    where: { replacementPostingId: { not: null } },
    orderBy: { leftAt: "asc" },
    select: {
      id: true,
      replacementPostingId: true,
      leftAt: true,
      milestones: { select: { collectVnd: true, collectedAt: true, cancelledAt: true } },
    },
  });
  return rows.map((r) => ({
    placementId: r.id,
    postingId: r.replacementPostingId!,
    leftAt: r.leftAt ? formatDate(r.leftAt) : "",
    ...replacementFee(r.milestones),
  }));
}

export async function adminReferralPostings(now = new Date()) {
  const [partner, headhunt, waiting, rows] = await Promise.all([
    getSetting("partner"),
    getSetting("headhunt"),
    replacementsWaiting(),
    db.jobPosting.findMany({
      where: {
        OR: [
          { referralJob: { closedAt: null } },
          { referralJob: { replacementAt: { not: null } } },
          {
            status: "PUBLISHED",
            acceptApplications: true,
            employer: { verifiedAt: { not: null } },
            OR: [{ deadline: null }, { deadline: { gt: now } }],
          },
        ],
      },
      orderBy: { publishedAt: "desc" },
      take: TAKE,
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        deadline: true,
        salaryMin: true,
        salaryMax: true,
        employer: { select: { name: true } },
        referralJob: {
          select: {
            plan: true,
            feeVnd: true,
            agreedBy: true,
            openedAt: true,
            closedAt: true,
            headhunt: true,
            affiliate: true,
            brief: true,
            briefAi: true,
            replacementAt: true,
          },
        },
        _count: { select: { headhuntClaims: true, candidateInvites: true } },
        applications: {
          where: { referral: { is: { revokedAt: null } } },
          select: { referral: { select: { kind: true, stage: true, review: true } } },
        },
      },
    }),
  ]);
  const plans = buildFeeSchedule(partner).filter((p) => (PLAN_IDS as readonly string[]).includes(p.id));
  const list = rows.map((r) => {
    const open = r.referralJob && !r.referralJob.closedAt ? r.referralJob : null;
    const referrals = r.applications.flatMap((a) => (a.referral ? [a.referral] : []));
    const qualified = referrals.filter(isQualified).length;
    return {
      postingId: r.id,
      slug: r.slug,
      title: r.title,
      company: r.employer.name,
      published: r.status === "PUBLISHED" && (!r.deadline || r.deadline > now),
      replacements: waiting.filter((w) => w.postingId === r.id),
      open: open
        ? {
            planLabel: plans.find((p) => p.id === open.plan)?.name ?? open.plan,
            feeVnd: open.feeVnd,
            agreedBy: open.agreedBy,
            openedAt: formatDate(open.openedAt),
            headhunt: open.headhunt,
            affiliate: open.affiliate,
            brief: open.brief ?? "",
            briefAi: open.briefAi,
            claims: r._count.headhuntClaims,
            invites: r._count.candidateInvites,
            headhuntReferrals: referrals.filter((x) => x.kind === "HEADHUNT").length,
            linkReferrals: referrals.filter((x) => x.kind === "AFFILIATE").length,
            qualified,
            slow: open.headhunt ? slowLevel({ openedAt: open.openedAt, qualified }, headhunt, now) : 0,
          }
        : null,
      plans: plans.map((p) => ({
        id: p.id as PlanId,
        label: p.name,
        suggested: suggestedFeeMillion(p.id, { min: r.salaryMin, max: r.salaryMax }, partner),
      })),
    };
  });
  // Tin cần người thay thế lên đầu, còn lại giữ thứ tự ngày đăng
  return [...list.filter((r) => r.replacements.length), ...list.filter((r) => !r.replacements.length)];
}

/** Hồ sơ được giới thiệu mà doanh nghiệp đã đánh dấu "Đã nhận việc", chưa chốt đi làm. */
export async function adminPendingPlacements(seesPii: boolean) {
  const waiting = await replacementsWaiting();
  const rows = await db.referral.findMany({
    where: { revokedAt: null, placement: null, application: { status: "HIRED" } },
    orderBy: { consentAt: "asc" },
    take: TAKE,
    select: {
      id: true,
      kind: true,
      consentAt: true,
      collaborator: { select: { displayNameEnc: true } },
      application: {
        select: {
          postingTitle: true,
          companyName: true,
          applicantNameEnc: true,
          statusAt: true,
          postingId: true,
          posting: { select: { referralJob: { select: { feeVnd: true } } } },
        },
      },
    },
  });
  return rows.map((r) => ({
    referralId: r.id,
    kind: r.kind,
    candidate: seesPii ? (decryptOptional(r.application.applicantNameEnc) ?? "Không rõ tên") : HIDDEN,
    collaborator: decryptOptional(r.collaborator.displayNameEnc) ?? "Cộng tác viên",
    postingTitle: r.application.postingTitle,
    company: r.application.companyName,
    hiredAt: formatDate(r.application.statusAt),
    appliedAt: formatDate(r.consentAt),
    /** Các lượt đã nghỉ của tin này đang chờ người thay thế */
    replacements: waiting.filter((w) => w.postingId === r.application.postingId),
    feeMillion: (r.application.posting.referralJob?.feeVnd ?? 0) / 1_000_000,
  }));
}

export async function adminPlacements(seesPii: boolean, now = new Date()) {
  const [cfg, rows] = await Promise.all([
    getSetting("collaborator"),
    db.placement.findMany({
      orderBy: { createdAt: "desc" },
      take: TAKE,
      include: {
        milestones: { orderBy: { seq: "asc" } },
        collaborator: { select: { collaborator: { select: { displayNameEnc: true } } } },
        referral: {
          select: { application: { select: { applicantNameEnc: true, posting: { select: { level: true } } } } },
        },
      },
    }),
  ]);
  return rows.map((p) => ({
    /** Nhóm phí có bảo hành: ghi nghỉ việc thì hỏi doanh nghiệp có muốn người thay thế không */
    guaranteed: p.referral !== null && hasReplacement(p.plan, p.referral.application.posting.level),
    replacement: p.replacementPostingId !== null,
    isReplacement: p.replacesId !== null,
    id: p.id,
    kind: p.kind,
    candidate: !p.referral
      ? "Người đã xoá dữ liệu"
      : seesPii
        ? (decryptOptional(p.referral.application.applicantNameEnc) ?? "Người đã rút hồ sơ")
        : HIDDEN,
    collaborator: p.collaborator
      ? (decryptOptional(p.collaborator.collaborator?.displayNameEnc) ?? "Cộng tác viên")
      : "Tài khoản đã xoá",
    postingTitle: p.postingTitle,
    company: p.companyName,
    feeVnd: p.feeVnd,
    ratePct: p.ratePct,
    tier: p.tier,
    commissionVnd: commissionVnd(p.feeVnd, p.ratePct),
    startDate: formatDate(p.startDate),
    startIso: p.startDate.toISOString(),
    leftAt: p.leftAt ? formatDate(p.leftAt) : null,
    milestones: p.milestones.map((m) => {
      const { state, waitingFor } = payoutState(m, p.milestones, p.startDate, now);
      return {
        id: m.id,
        label: m.label,
        collectVnd: m.collectVnd,
        payoutVnd: m.payoutVnd,
        taxVnd: m.paidAt ? (m.taxVnd ?? 0) : withholdingVnd(m.payoutVnd, cfg),
        collectedAt: m.collectedAt ? formatDate(m.collectedAt) : null,
        paidAt: m.paidAt ? formatDate(m.paidAt) : null,
        cancelled: m.cancelledAt !== null,
        // Đang nằm trong một yêu cầu rút: chi ở tab Rút tiền, không chi lẻ ở đây
        inWithdrawal: m.withdrawalId !== null && m.paidAt === null,
        state,
        waitingFor,
      };
    }),
  }));
}
