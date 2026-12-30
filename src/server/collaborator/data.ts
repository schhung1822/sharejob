import "server-only";
import {
  buildMilestones,
  commissionVnd,
  computeScore,
  effectiveRank,
  EMPTY_COUNTS,
  nextTierGap,
  rateFor,
  stageIndex,
  simulateOnboards,
  tierFor,
  walletTotals,
  type RankCounts,
} from "@/lib/collaborator";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import { decryptOptional } from "@/lib/crypto";
import { isQualified } from "@/lib/headhunt";
import { readSchedule } from "@/lib/recruiting";
import { db } from "@/lib/db";
import { appBaseUrl } from "@/server/mcp/url";
import { resolveProvinces } from "@/lib/jobboard";
import { buildPosts } from "@/lib/referral-post";
import { getJobCatalog } from "@/server/jobboard";
import { getSetting } from "@/server/settings";

/**
 * Đọc dữ liệu cho khu cộng tác viên. Mọi hàm nhận `userId` chỉ trả dữ liệu của chính người đó. Về người được giới thiệu
 * chỉ đọc họ tên, tên tin, công ty, trạng thái và thời điểm - không đọc CV, liên hệ, lời nhắn hay câu trả lời sàng lọc.
 */

const DAY_MS = 86_400_000;

export async function getCollaborator(userId: string) {
  const row = await db.collaborator.findUnique({
    where: { userId },
    select: { status: true, displayNameEnc: true, createdAt: true },
  });
  return row
    ? { status: row.status, displayName: decryptOptional(row.displayNameEnc) ?? "", createdAt: row.createdAt }
    : null;
}

/** Kết quả trong kỳ (mặc định 90 ngày), dùng để tính hạng. */
export async function rankCounts(userId: string, windowDays: number, now = new Date()): Promise<RankCounts> {
  const since = new Date(now.getTime() - windowDays * DAY_MS);
  const [referrals, placements] = await Promise.all([
    db.referral.findMany({
      where: { collaboratorId: userId, revokedAt: null, consentAt: { gte: since } },
      select: { stage: true, review: true },
    }),
    db.placement.findMany({
      where: { collaboratorId: userId, startDate: { gte: since } },
      select: { startDate: true, leftAt: true, milestones: { select: { day: true } } },
    }),
  ]);
  const reached = (stage: string) => referrals.filter((r) => stageIndex(r.stage) >= stageIndex(stage)).length;
  return {
    ...EMPTY_COUNTS,
    submitted: referrals.length,
    // Đạt = qua bước duyệt của sharejob.vn (kênh Tuyển hộ) hoặc được nhà tuyển dụng rút gọn
    qualified: referrals.filter(isQualified).length,
    interviewed: reached("INTERVIEW"),
    offered: reached("OFFERED"),
    onboarded: placements.length,
    // Nghỉ trước mốc cuối của gói = nghỉ trong thời gian bảo hành
    left: placements.filter(
      (p) =>
        p.leftAt && p.leftAt.getTime() < p.startDate.getTime() + Math.max(...p.milestones.map((m) => m.day)) * DAY_MS,
    ).length,
  };
}

export async function loadRank(userId: string, now = new Date()) {
  const [cfg, partner] = await Promise.all([getSetting("collaborator"), getSetting("partner")]);
  const [counts, held] = await Promise.all([
    rankCounts(userId, cfg.windowDays, now),
    db.collaborator.findUnique({ where: { userId }, select: { heldTier: true, belowSince: true } }),
  ]);
  const score = computeScore(counts, cfg);
  const earned = tierFor(score.total, counts, cfg);
  const { tier, heldUntil } = effectiveRank(earned, held, cfg.graceDays, now);
  const more = simulateOnboards(counts, cfg);
  // Đang giữ hạng cao hơn kết quả thì mô phỏng cũng không thấp hơn hạng đang giữ
  const nextTier = effectiveRank(more.tier, held, cfg.graceDays, now).tier;
  return {
    counts,
    score,
    /** Hạng đang áp dụng (có thể đang được giữ); `earned` là hạng theo kết quả hiện tại */
    tier,
    earned,
    heldUntil,
    oneMore: { score: more.score, tier: nextTier, ratePct: rateFor(nextTier, partner) },
    ratePct: rateFor(tier, partner),
    gap: nextTierGap(score.total, counts, cfg),
    windowDays: cfg.windowDays,
  };
}

/** Cộng tác viên đang bị tạm khoá hoặc chờ duyệt không được xem tên người được giới thiệu. */
async function mayViewPeople(userId: string): Promise<boolean> {
  return (await getCollaborator(userId))?.status === "ACTIVE";
}

export async function loadPlacements(userId: string) {
  const [active, rows] = await Promise.all([
    mayViewPeople(userId),
    db.placement.findMany({
      where: { collaboratorId: userId },
      orderBy: { startDate: "desc" },
      take: 100,
      include: {
        milestones: { orderBy: { seq: "asc" } },
        referral: {
          select: {
            revokedAt: true,
            application: { select: { applicantNameEnc: true, applicant: { select: { status: true } } } },
          },
        },
      },
    }),
  ]);
  return rows.map((p) => {
    // Người được giới thiệu đã rút đồng ý, rút hồ sơ hoặc xoá tài khoản thì không còn gì mới về họ
    const shared =
      p.referral && !p.referral.revokedAt && p.referral.application.applicant.status === "ACTIVE" ? p.referral : null;
    return {
      id: p.id,
      kind: p.kind,
      postingTitle: p.postingTitle,
      companyName: p.companyName,
      candidateName: shared && active ? decryptOptional(shared.application.applicantNameEnc) : null,
      feeVnd: p.feeVnd,
      tier: p.tier,
      ratePct: p.ratePct,
      commissionVnd: commissionVnd(p.feeVnd, p.ratePct),
      startDate: p.startDate,
      leftAt: shared ? p.leftAt : null,
      milestones: p.milestones,
    };
  });
}

export async function loadWallet(userId: string, now = new Date()) {
  return walletTotals(await loadPlacements(userId), now);
}

/** Người nộp hồ sơ qua link chia sẻ của tôi (kênh Tuyển hộ xem ở `headhunt-data.ts`). */
export async function listReferred(userId: string) {
  if (!(await mayViewPeople(userId))) return [];
  const rows = await db.referral.findMany({
    where: { collaboratorId: userId, kind: "AFFILIATE", revokedAt: null },
    orderBy: { consentAt: "desc" },
    take: 200,
    select: {
      id: true,
      consentAt: true,
      link: { select: { label: true } },
      placement: { select: { id: true, startDate: true } },
      application: {
        select: {
          status: true,
          statusAt: true,
          postingTitle: true,
          companyName: true,
          applicantNameEnc: true,
          applicant: { select: { status: true } },
        },
      },
    },
  });
  return rows.map((r) => {
    const gone = r.application.status === "WITHDRAWN" || r.application.applicant.status !== "ACTIVE";
    return {
      id: r.id,
      name: gone ? null : decryptOptional(r.application.applicantNameEnc),
      postingTitle: r.application.postingTitle,
      companyName: r.application.companyName,
      status: r.application.status,
      statusAt: r.application.statusAt,
      referredAt: r.consentAt,
      channel: r.link?.label ?? null,
      placed: r.placement !== null,
    };
  });
}

async function loadPostTemplates() {
  const cfg = await getSetting("collaborator");
  return { facebook: cfg.postTemplateFacebook, zalo: cfg.postTemplateZalo, linkedin: cfg.postTemplateLinkedin };
}

/** Tin đang nhận giới thiệu, kèm hoa hồng ước tính theo hạng hiện tại của người xem và link của họ. */
export async function listMarket(userId: string, now = new Date()) {
  const [rank, partner, origin, templates, catalog, jobs] = await Promise.all([
    loadRank(userId, now),
    getSetting("partner"),
    appBaseUrl(),
    loadPostTemplates(),
    getJobCatalog(),
    db.referralJob.findMany({
      where: {
        closedAt: null,
        affiliate: true,
        posting: {
          status: "PUBLISHED",
          OR: [{ deadline: null }, { deadline: { gt: now } }],
          employer: { ownerId: { not: userId } },
        },
      },
      orderBy: { openedAt: "desc" },
      take: 100,
      select: {
        plan: true,
        feeVnd: true,
        schedule: true,
        openedAt: true,
        replacementAt: true,
        posting: {
          select: {
            id: true,
            slug: true,
            title: true,
            salaryMin: true,
            salaryMax: true,
            provinceSlugs: true,
            fieldSlug: true,
            headcount: true,
            deadline: true,
            headhuntSaves: { where: { collaboratorId: userId }, select: { id: true } },
            employer: { select: { name: true } },
            referralLinks: {
              select: {
                id: true,
                code: true,
                label: true,
                clicks: true,
                collaboratorId: true,
                _count: { select: { referrals: { where: { revokedAt: null } } } },
              },
              orderBy: { createdAt: "asc" },
            },
          },
        },
      },
    }),
  ]);
  const schedule = buildFeeSchedule(partner);
  return {
    rank,
    jobs: jobs.map((j) => {
      const plan = readSchedule(j.schedule) ?? schedule.find((p) => p.id === j.plan) ?? schedule[0]!;
      const links = j.posting.referralLinks;
      return {
        postingId: j.posting.id,
        slug: j.posting.slug,
        title: j.posting.title,
        company: j.posting.employer.name,
        salaryMin: j.posting.salaryMin,
        salaryMax: j.posting.salaryMax,
        provinceSlugs: j.posting.provinceSlugs,
        fieldSlug: j.posting.fieldSlug,
        openedAt: j.openedAt,
        replacement: j.replacementAt !== null,
        saved: j.posting.headhuntSaves.length > 0,
        headcount: j.posting.headcount,
        deadline: j.posting.deadline,
        commissionVnd: commissionVnd(j.feeVnd, rank.ratePct),
        payouts: buildMilestones(plan, j.feeVnd, rank.ratePct).filter((m) => m.payoutVnd > 0),
        collaborators: new Set(links.map((l) => l.collaboratorId)).size,
        referrals: links.reduce((sum, l) => sum + l._count.referrals, 0),
        links: links
          .filter((l) => l.collaboratorId === userId)
          .map((l) => {
            const url = `${origin}/gt/${l.code}`;
            const posts = buildPosts(
              templates,
              {
                title: j.posting.title,
                company: j.posting.employer.name,
                salaryMin: j.posting.salaryMin,
                salaryMax: j.posting.salaryMax,
                places: resolveProvinces(j.posting.provinceSlugs, catalog.provinces).map((p) => p.name),
                deadline: j.posting.deadline,
              },
              url,
            );
            return { id: l.id, label: l.label, clicks: l.clicks, url, posts };
          }),
      };
    }),
  };
}

/** Hiệu quả từng link: lượt bấm → ứng tuyển → rút gọn → phỏng vấn → đi làm. */
export async function listLinks(userId: string, now = new Date()) {
  const [origin, templates, catalog] = await Promise.all([appBaseUrl(), loadPostTemplates(), getJobCatalog()]);
  const rows = await db.referralLink.findMany({
    where: { collaboratorId: userId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      code: true,
      label: true,
      clicks: true,
      createdAt: true,
      posting: {
        select: {
          title: true,
          status: true,
          deadline: true,
          salaryMin: true,
          salaryMax: true,
          provinceSlugs: true,
          referralJob: { select: { closedAt: true, affiliate: true } },
          employer: { select: { name: true } },
        },
      },
      referrals: { where: { revokedAt: null }, select: { stage: true, placement: { select: { id: true } } } },
    },
  });
  return rows.map((l) => {
    const reached = (stage: string) => l.referrals.filter((r) => stageIndex(r.stage) >= stageIndex(stage)).length;
    const url = `${origin}/gt/${l.code}`;
    return {
      id: l.id,
      url,
      posts: buildPosts(
        templates,
        {
          title: l.posting.title,
          company: l.posting.employer.name,
          salaryMin: l.posting.salaryMin,
          salaryMax: l.posting.salaryMax,
          places: resolveProvinces(l.posting.provinceSlugs, catalog.provinces).map((p) => p.name),
          deadline: l.posting.deadline,
        },
        url,
      ),
      label: l.label,
      postingTitle: l.posting.title,
      company: l.posting.employer.name,
      // Tin còn hiển thị, còn hạn và còn mở tuyển hộ thì link mới ghi nhận được
      active:
        l.posting.status === "PUBLISHED" &&
        (!l.posting.deadline || l.posting.deadline > now) &&
        l.posting.referralJob !== null &&
        l.posting.referralJob.closedAt === null &&
        l.posting.referralJob.affiliate,
      createdAt: l.createdAt,
      clicks: l.clicks,
      applied: l.referrals.length,
      shortlisted: reached("SHORTLISTED"),
      interviewed: reached("INTERVIEW"),
      hired: l.referrals.filter((r) => r.placement).length,
    };
  });
}
