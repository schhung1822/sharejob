import "server-only";
import { db } from "@/lib/db";
import { interviewReminderRange } from "@/lib/interview";
import { notifyApplicantOfInterview } from "./notify";
import { getSetting } from "@/server/settings";

/**
 * Email nhắc ứng viên trước giờ phỏng vấn. Chạy trong `dailyMaintenance()`: nhắc các hồ sơ đang ở "Mời phỏng vấn" có giờ hẹn
 * trong 36 giờ tới (xem `interviewReminderRange`). Mỗi giờ hẹn chỉ nhắc một lần: đánh dấu `interviewRemindedAt` nguyên tử TRƯỚC
 * khi gửi nên hai lần chạy chồng nhau không gửi đôi; doanh nghiệp đổi giờ hẹn thì dấu được đặt lại để giờ mới được nhắc.
 * Theo cài đặt `jobs.applicationNotifyCandidate` (tắt thì không nhắc). Email không mang địa điểm hay ghi chú. Trả về số email đã xếp gửi.
 */
export async function sendInterviewReminders(now: Date): Promise<number> {
  if (!(await getSetting("jobs")).applicationNotifyCandidate) return 0;
  const { from, to } = interviewReminderRange(now);
  const due = {
    status: "INTERVIEW" as const,
    interviewAt: { gt: from, lte: to },
    interviewRemindedAt: null,
    applicant: { status: "ACTIVE" as const },
  };
  const rows = await db.jobApplication.findMany({
    where: due,
    select: { id: true, applicantId: true, postingTitle: true, companyName: true, interviewAt: true },
    take: 500,
  });
  let sent = 0;
  for (const r of rows) {
    if (!r.interviewAt) continue;
    const claimed = await db.jobApplication.updateMany({
      where: { ...due, id: r.id, interviewAt: r.interviewAt },
      data: { interviewRemindedAt: now },
    });
    if (!claimed.count) continue;
    await notifyApplicantOfInterview({
      applicantId: r.applicantId,
      postingTitle: r.postingTitle,
      companyName: r.companyName,
      interviewAt: r.interviewAt,
    });
    sent++;
  }
  return sent;
}
