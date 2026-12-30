import "server-only";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { maskAccountNumber } from "@/lib/payout";
import { readOwnPayee } from "./payout-core";

/** Phần "cộng tác viên / giới thiệu" trong bản tải dữ liệu cá nhân. */
export async function exportReferralData(userId: string) {
  const [program, placements, referred, shared, payee, withdrawals] = await Promise.all([
    db.collaborator.findUnique({
      where: { userId },
      include: {
        links: {
          select: { label: true, code: true, clicks: true, createdAt: true, posting: { select: { title: true } } },
        },
        claims: { select: { createdAt: true, posting: { select: { title: true } } } },
        saves: { select: { createdAt: true, posting: { select: { title: true } } } },
        jobAlert: true,
        // Lời mời riêng: không kèm biệt danh và nhận xét vì nói về người khác
        invites: {
          select: { status: true, createdAt: true, expiresAt: true, posting: { select: { title: true } } },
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
        kind: true,
        review: true,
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
        kind: true,
        review: true,
        reviewReason: true,
        stage: true,
        consentAt: true,
        revokedAt: true,
        invite: { select: { pitchEnc: true } },
        events: { orderBy: { at: "asc" }, select: { step: true, round: true, interviewAt: true, at: true } },
        application: { select: { postingTitle: true, companyName: true } },
        collaborator: { select: { displayNameEnc: true } },
        placement: { select: { startDate: true, leftAt: true, feeVnd: true } },
      },
    }),
    readOwnPayee(userId),
    db.withdrawal.findMany({
      where: { collaboratorId: userId },
      orderBy: { requestedAt: "desc" },
      select: {
        status: true,
        grossVnd: true,
        taxVnd: true,
        itemCount: true,
        payeeHint: true,
        requestedAt: true,
        decidedAt: true,
        bankRef: true,
        rejectReason: true,
      },
    }),
  ]);
  return {
    collaboratorProgram: program
      ? {
          status: program.status,
          displayName: decryptOptional(program.displayNameEnc),
          joinedAt: program.createdAt,
          heldTier: program.heldTier,
          belowTierSince: program.belowSince,
          links: program.links.map((l) => ({
            job: l.posting.title,
            channel: l.label,
            code: l.code,
            clicks: l.clicks,
            createdAt: l.createdAt,
          })),
          headhuntJobs: program.claims.map((c) => ({ job: c.posting.title, claimedAt: c.createdAt })),
          // Việc đã lưu ở kênh Tuyển hộ và kênh Chia sẻ link (tên khoá giữ từ lúc chỉ có kênh Tuyển hộ)
          savedHeadhuntJobs: program.saves.map((s) => ({ job: s.posting.title, savedAt: s.createdAt })),
          // Tiêu chí theo dõi việc và việc bạn có bật email báo việc mới không
          jobAlert: program.jobAlert
            ? {
                fields: program.jobAlert.fieldSlugs,
                provinces: program.jobAlert.provinceSlugs,
                minCommissionMillion: program.jobAlert.minCommission,
                minSalaryMillion: program.jobAlert.minSalary,
                headhuntChannel: program.jobAlert.headhunt,
                shareLinkChannel: program.jobAlert.affiliate,
                emailAlerts: program.jobAlert.email,
                emailConsentAt: program.jobAlert.consentAt,
                // Mốc tính "việc mới" cho email kế tiếp: dời khi bạn lưu, đổi tiêu chí và mỗi lần gửi email
                newJobsCountedFrom: program.jobAlert.notifiedAt,
                savedAt: program.jobAlert.updatedAt,
              }
            : null,
          invites: program.invites.map((i) => ({
            job: i.posting.title,
            status: i.status,
            createdAt: i.createdAt,
            expiresAt: i.expiresAt,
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
    // Tài khoản nhận hoa hồng: số tài khoản chỉ hiện bốn số cuối (bản đầy đủ bạn xem và sửa ở trang Ví hoa hồng)
    payoutAccount: payee
      ? { bank: payee.bank, holder: payee.holder, number: maskAccountNumber(payee.number), savedAt: payee.savedAt }
      : null,
    withdrawals: withdrawals.map((w) => ({
      status: w.status,
      grossVnd: w.grossVnd,
      taxVnd: w.taxVnd,
      netVnd: w.grossVnd - w.taxVnd,
      items: w.itemCount,
      account: w.payeeHint,
      requestedAt: w.requestedAt,
      decidedAt: w.decidedAt,
      rejectReason: w.rejectReason,
    })),
    referrals: referred.map((r) => ({
      job: r.application.postingTitle,
      company: r.application.companyName,
      channel: r.kind,
      review: r.review,
      stage: r.stage,
      consentAt: r.consentAt,
      revokedAt: r.revokedAt,
    })),
    referralSharing: shared.map((r) => ({
      job: r.application.postingTitle,
      company: r.application.companyName,
      sharedWith: decryptOptional(r.collaborator.displayNameEnc),
      channel: r.kind,
      noteAboutYou: decryptOptional(r.invite?.pitchEnc),
      review: r.review,
      reviewReason: r.reviewReason,
      timeline: r.events,
      stage: r.stage,
      startDate: r.placement?.startDate ?? null,
      leftAt: r.placement?.leftAt ?? null,
      feeVnd: r.placement?.feeVnd ?? null,
      consentAt: r.consentAt,
      revokedAt: r.revokedAt,
    })),
  };
}
