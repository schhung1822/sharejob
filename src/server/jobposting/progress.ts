import "server-only";
import { db } from "@/lib/db";
import { postingProgress, type PostingProgress } from "@/lib/employer-stats";

/** Số tin nhiều nhất trong bảng tiến độ; tin mới cập nhật đứng trước. */
const MAX_POSTINGS = 50;

export type PostingProgressRow = PostingProgress & { id: string; title: string; status: string; headcount: number };

/**
 * Tiến độ các tin đang hiển thị hoặc đã đóng mà có hồ sơ, của chính người đăng: hồ sơ theo bước, số cộng tác viên đang
 * tìm người và phí tuyển hộ. Chỉ đếm - không đọc tên, CV, cũng không đọc danh tính cộng tác viên. Hồ sơ đang chờ
 * sharejob.vn duyệt (`heldAt`) không được tính vì người đăng chưa thấy hồ sơ đó.
 */
export async function listPostingProgress(ownerId: string, now = new Date()): Promise<PostingProgressRow[]> {
  const visible = { heldAt: null, status: { not: "WITHDRAWN" as const }, applicant: { status: "ACTIVE" as const } };
  const rows = await db.jobPosting.findMany({
    where: {
      employer: { ownerId },
      OR: [{ status: "PUBLISHED" }, { status: "CLOSED", applications: { some: visible } }],
    },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
    take: MAX_POSTINGS,
    select: {
      id: true,
      title: true,
      status: true,
      headcount: true,
      publishedAt: true,
      applications: {
        where: visible,
        select: { status: true, statusAt: true, referral: { select: { revokedAt: true } } },
      },
      referralJob: { select: { feeVnd: true, closedAt: true } },
      headhuntClaims: { select: { collaboratorId: true } },
      referralLinks: { select: { collaboratorId: true } },
    },
  });
  // Phí tính theo lượt đi làm đã chốt, kể cả khi ứng viên sau đó rút hồ sơ hoặc ngừng chia sẻ
  const placements = await db.placement.findMany({
    where: { referral: { application: { postingId: { in: rows.map((r) => r.id) } } } },
    select: {
      milestones: { select: { collectVnd: true, collectedAt: true, cancelledAt: true } },
      referral: { select: { application: { select: { postingId: true } } } },
    },
  });
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    status: r.status,
    headcount: r.headcount,
    ...postingProgress(
      {
        headcount: r.headcount,
        publishedAt: r.publishedAt,
        applications: r.applications.map((a) => ({
          status: a.status,
          statusAt: a.statusAt,
          referred: a.referral !== null && a.referral.revokedAt === null,
        })),
        service: r.referralJob
          ? {
              feeVnd: r.referralJob.feeVnd,
              open: r.referralJob.closedAt === null && r.status === "PUBLISHED",
              collaborators: new Set([...r.headhuntClaims, ...r.referralLinks].map((c) => c.collaboratorId)).size,
              placements: placements.filter((p) => p.referral?.application.postingId === r.id).map((p) => p.milestones),
            }
          : null,
      },
      now,
    ),
  }));
}
