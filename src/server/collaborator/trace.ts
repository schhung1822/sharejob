import "server-only";
import type { Prisma } from "@prisma/client";

/**
 * Ứng viên ngừng chia sẻ hoặc rút hồ sơ: xoá dòng thời gian, lời nhận xét và lý do duyệt của lượt giới thiệu. Dòng `Referral` giữ lại
 * (mã băm câu đồng ý, thời điểm) làm bằng chứng; không còn gì về diễn biến hồ sơ.
 */
export async function wipeReferralTrace(tx: Prisma.TransactionClient, applicationId: string): Promise<void> {
  await tx.referralEvent.deleteMany({ where: { referral: { applicationId } } });
  await tx.candidateInvite.updateMany({
    where: { referral: { applicationId } },
    data: { pitchEnc: null, labelEnc: null },
  });
  await tx.referral.updateMany({ where: { applicationId }, data: { reviewReason: null } });
}
