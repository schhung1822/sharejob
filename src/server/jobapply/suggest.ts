import "server-only";
import { formatSalaryRange } from "@/lib/format";
import { db } from "@/lib/db";
import { getSuggestedJobs } from "@/server/jobboard";
import { getProfile } from "@/server/profile/repo";

export type JobSuggestion = { slug: string; title: string; company: string; detail: string };

export const SUGGESTION_COUNT = 3;

/**
 * Vài việc đang tuyển gần với hồ sơ của người này (và chữ của tệp CV vừa chấm, nếu có), bỏ các tin đã nộp.
 * Tính tại chỗ: không lưu gì, không dùng AI, không dùng câu trả lời khảo sát.
 */
export async function loadJobSuggestions(userId: string, text?: string): Promise<JobSuggestion[]> {
  const [profile, applied] = await Promise.all([
    getProfile(userId),
    db.jobApplication.findMany({
      where: { applicantId: userId, status: { not: "WITHDRAWN" } },
      select: { posting: { select: { slug: true } } },
    }),
  ]);
  const fields = profile?.fieldIds.length
    ? await db.fieldCategory.findMany({ where: { id: { in: profile.fieldIds } }, select: { slug: true } })
    : [];
  const jobs = await getSuggestedJobs(
    {
      title: profile?.targetTitle ?? "",
      skills: profile?.skills.map((s) => s.name) ?? [],
      fields: fields.map((f) => f.slug),
      text,
    },
    SUGGESTION_COUNT,
    applied.map((a) => a.posting.slug),
  );
  return jobs.map((j) => ({
    slug: j.slug,
    title: j.title,
    company: j.company.name,
    detail: [formatSalaryRange(j.salaryMin, j.salaryMax), j.provinces.map((p) => p.name).join(", ")]
      .filter(Boolean)
      .join(" · "),
  }));
}
