import "server-only";
import { db } from "@/lib/db";
import { RESPONSE_WINDOW_DAYS, hiringDocsReady, responseStats, type ResponseStats } from "@/lib/hiring";
import { hasDatabase } from "@/lib/runtime";
import { getSetting } from "@/server/settings";
import { loadApplicationDocs } from "./docs";

/**
 * Tỉ lệ và thời gian phản hồi hồ sơ của một nhà tuyển dụng trong 90 ngày qua. Chỉ đếm thời điểm nộp và thời điểm trả lời,
 * không đọc nội dung hồ sơ hay thông tin ứng viên.
 */
const DAY_MS = 86_400_000;
const DEFAULT_GRACE_HOURS = 48;

async function readRows(where: { employerId: string } | { employer: { ownerId: string } }, now: Date) {
  const rows = await db.jobApplication.findMany({
    where: {
      status: { not: "WITHDRAWN" },
      heldAt: null,
      createdAt: { gte: new Date(now.getTime() - RESPONSE_WINDOW_DAYS * DAY_MS) },
      posting: where,
    },
    select: { createdAt: true, deliveredAt: true, firstResponseAt: true },
    take: 5000,
  });
  // Hồ sơ tuyển hộ: đồng hồ của nhà tuyển dụng chạy từ lúc họ nhận được hồ sơ
  return rows.map((r) => ({ createdAt: r.deliveredAt ?? r.createdAt, firstResponseAt: r.firstResponseAt }));
}

/** Cho chính người đăng (trang Thống kê): mọi tin của họ, không cần ngưỡng tối thiểu. */
export async function loadOwnResponseStats(ownerId: string, now: Date = new Date()): Promise<ResponseStats | null> {
  const cfg = await getSetting("jobs");
  const rows = await readRows({ employer: { ownerId } }, now);
  return responseStats(rows, now, { graceHours: cfg.employerReminderHours || DEFAULT_GRACE_HOURS, min: 1 });
}

/**
 * Cho trang tin công khai: chỉ khi quản trị viên bật `jobs.responseBadgeEnabled`, văn bản pháp lý đã công bố đủ mới và đủ số
 * hồ sơ tối thiểu.
 */
export async function loadResponseBadge(slug: string, now: Date = new Date()): Promise<ResponseStats | null> {
  if (!hasDatabase()) return null;
  const cfg = await getSetting("jobs");
  if (!cfg.responseBadgeEnabled) return null;
  const docs = await loadApplicationDocs();
  if (!docs.ok || !hiringDocsReady(docs)) return null;
  const posting = await db.jobPosting.findUnique({
    where: { slug },
    select: { employerId: true, employer: { select: { managed: true } } },
  });
  // Tin nhận thay: thao tác là của sharejob.vn, không được gắn số đo đó cho công ty
  if (!posting || posting.employer?.managed) return null;
  const rows = await readRows({ employerId: posting.employerId }, now);
  return responseStats(rows, now, {
    graceHours: cfg.employerReminderHours || DEFAULT_GRACE_HOURS,
    min: cfg.responseBadgeMinApplications,
  });
}
