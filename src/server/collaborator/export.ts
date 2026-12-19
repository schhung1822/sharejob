import "server-only";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";

/** Phần "cộng tác viên / giới thiệu" trong bản tải dữ liệu cá nhân. */
export async function exportReferralData(userId: string) {
  const [program, placements, referred, shared] = await Promise.all([
    db.collaborator.findUnique({
      where: { userId },
      include: {
        links: {
          select: { label: true, code: true, clicks: true, createdAt: true, posting: { select: { title: true } } },
        },
      },
    }),
    db.placement.findMany({
      where: { collaboratorId: userId },
      orderBy: { startDate: "desc" },
      include: { milestones: { orderBy: { seq: "asc" } } },
    }),
    // Lượt giới thiệu của bạn: không kèm thông tin người được giới thiệu
    db.referral.findMany({
      where: { collaboratorId: userId },
      orderBy: { consentAt: "desc" },
      select: {
        stage: true,
        consentAt: true,
        revokedAt: true,
        application: { select: { postingTitle: true, companyName: true } },
      },
    }),
    // Hồ sơ của chính bạn đã (hoặc từng) chia sẻ với người giới thiệu
    db.referral.findMany({
      where: { application: { applicantId: userId } },
      select: {
        stage: true,
        consentAt: true,
        revokedAt: true,
        application: { select: { postingTitle: true, companyName: true } },
        collaborator: { select: { displayNameEnc: true } },
        placement: { select: { startDate: true, leftAt: true, feeVnd: true } },
      },
    }),
  ]);
  return {
    collaboratorProgram: program
      ? {
          status: program.status,
          displayName: decryptOptional(program.displayNameEnc),
          joinedAt: program.createdAt,
          links: program.links.map((l) => ({
            job: l.posting.title,
            channel: l.label,
            code: l.code,
            clicks: l.clicks,
            createdAt: l.createdAt,
          })),
        }
      : null,
    // Khoản hoa hồng của bạn (không kèm thông tin người được giới thiệu)
    commissions: placements.map((p) => ({
      job: p.postingTitle,
      company: p.companyName,
      tier: p.tier,
      ratePct: p.ratePct,
      startDate: p.startDate,
      milestones: p.milestones.map((m) => ({
        milestone: m.label,
        amountVnd: m.payoutVnd,
        paidAt: m.paidAt,
        taxVnd: m.taxVnd,
        cancelledAt: m.cancelledAt,
      })),
    })),
    referrals: referred.map((r) => ({
      job: r.application.postingTitle,
      company: r.application.companyName,
      stage: r.stage,
      consentAt: r.consentAt,
      revokedAt: r.revokedAt,
    })),
    referralSharing: shared.map((r) => ({
      job: r.application.postingTitle,
      company: r.application.companyName,
      sharedWith: decryptOptional(r.collaborator.displayNameEnc),
      stage: r.stage,
      startDate: r.placement?.startDate ?? null,
      leftAt: r.placement?.leftAt ?? null,
      feeVnd: r.placement?.feeVnd ?? null,
      consentAt: r.consentAt,
      revokedAt: r.revokedAt,
    })),
  };
}
