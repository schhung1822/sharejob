import "server-only";
import { db } from "@/lib/db";
import { ActionError } from "@/lib/action";
import { SAVED_LIMIT_MESSAGE } from "@/lib/saved-jobs";

/**
 * Việc đã lưu của ứng viên. Mọi hàm nhận `userId` và chỉ chạm dòng của chính người đó. Không có AI trong luồng này, và
 * dữ liệu này không dùng cho MCP, nhà tuyển dụng, chiến dịch hay chọn người nhận tin (tests/unit/saved-jobs-isolation.test.ts).
 */

/** Mã các tin người này đã lưu (để tô nút Lưu trên mọi thẻ việc). Giới hạn bởi `jobs.savedJobsMax` nên luôn nhỏ. */
export async function listSavedIds(userId: string): Promise<string[]> {
  const rows = await db.savedJob.findMany({
    where: { userId },
    select: { postingId: true },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  return rows.map((r) => r.postingId);
}

export type SavedRow = {
  postingId: string;
  savedAt: Date;
  slug: string;
  title: string;
  status: string;
  deadline: Date | null;
  companyName: string;
  /** Đã nộp hồ sơ vào tin này (chưa rút) */
  applied: boolean;
};

/** Tin đã lưu, lưu gần nhất trước, kèm tình trạng hiện tại của tin và việc đã nộp hồ sơ hay chưa. */
export async function listSaved(userId: string): Promise<SavedRow[]> {
  const rows = await db.savedJob.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take: 500,
    select: {
      postingId: true,
      createdAt: true,
      posting: {
        select: {
          slug: true,
          title: true,
          status: true,
          deadline: true,
          employer: { select: { name: true } },
          applications: { where: { applicantId: userId, status: { not: "WITHDRAWN" } }, select: { id: true }, take: 1 },
        },
      },
    },
  });
  return rows.map((r) => ({
    postingId: r.postingId,
    savedAt: r.createdAt,
    slug: r.posting.slug,
    title: r.posting.title,
    status: r.posting.status,
    deadline: r.posting.deadline,
    companyName: r.posting.employer.name,
    applied: r.posting.applications.length > 0,
  }));
}

/**
 * Lưu một tin. Chỉ tin đang hiển thị (đã duyệt, chưa hết hạn) mới lưu được; đã lưu rồi thì không làm gì (không lỗi).
 * Đủ `max` việc thì từ chối. Hai yêu cầu song song không vượt giới hạn: đếm và tạo trong cùng một giao dịch có khoá hàng
 * người dùng.
 */
export async function saveJob(userId: string, postingId: string, max: number, now: Date = new Date()): Promise<void> {
  await db.$transaction(async (tx) => {
    const posting = await tx.jobPosting.findUnique({
      where: { id: postingId },
      select: { status: true, deadline: true },
    });
    if (!posting || posting.status !== "PUBLISHED" || !posting.deadline || posting.deadline <= now)
      throw new ActionError("Tin này không còn hiển thị nên chưa lưu được.");
    // Khoá hàng người dùng để các lần lưu của cùng một tài khoản xếp hàng (không vượt giới hạn khi bấm nhiều lần)
    await tx.$queryRaw`SELECT 1 FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const existing = await tx.savedJob.findUnique({
      where: { userId_postingId: { userId, postingId } },
      select: { id: true },
    });
    if (existing) return;
    if ((await tx.savedJob.count({ where: { userId } })) >= max) throw new ActionError(SAVED_LIMIT_MESSAGE(max));
    await tx.savedJob.create({ data: { userId, postingId } });
  });
}

/** Bỏ lưu. Luôn làm được (kể cả khi tin đã đóng); chưa lưu thì không làm gì. */
export async function unsaveJob(userId: string, postingId: string): Promise<void> {
  await db.savedJob.deleteMany({ where: { userId, postingId } });
}

/** Số việc người này đã lưu. */
export function countSaved(userId: string): Promise<number> {
  return db.savedJob.count({ where: { userId } });
}
