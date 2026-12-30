import "server-only";
import { db } from "@/lib/db";
import {
  RESPONSE_BADGE_FLOOR,
  RESPONSE_CLOCK_START,
  RESPONSE_WINDOW_DAYS,
  badgeDocsReady,
  responseStats,
  toResponseBadge,
  type ResponseBadge,
  type ResponseStats,
} from "@/lib/hiring";
import { hasDatabase } from "@/lib/runtime";
import { getSetting } from "@/server/settings";
import { loadApplicationDocs } from "./docs";

/**
 * Tỉ lệ và thời gian phản hồi hồ sơ của một nhà tuyển dụng trong 90 ngày qua. Chỉ đếm thời điểm nộp và thời điểm trả lời,
 * không đọc nội dung hồ sơ hay thông tin ứng viên.
 */
const DAY_MS = 86_400_000;
const DEFAULT_GRACE_HOURS = 48;
/** Trần số hồ sơ đọc cho một lần tính nhiều nhà tuyển dụng (chợ việc của cộng tác viên, tối đa 100 tin mỗi kênh). */
const MANY_TAKE = 20_000;

type Row = { createdAt: Date; firstResponseAt: Date | null };

/** 90 ngày gần nhất, nhưng không lùi quá mốc mà thời điểm phản hồi bắt đầu được ghi đúng. */
const windowStart = (now: Date) =>
  new Date(Math.max(now.getTime() - RESPONSE_WINDOW_DAYS * DAY_MS, RESPONSE_CLOCK_START.getTime()));

/**
 * Hồ sơ được tính: chưa rút, không đang giữ duyệt, và ứng viên còn tài khoản (ứng viên đã yêu cầu xoá tài khoản thì nhà
 * tuyển dụng không còn mở được hồ sơ, không tính là họ chậm phản hồi).
 */
const COUNTED = { status: { not: "WITHDRAWN" }, heldAt: null, applicant: { status: "ACTIVE" } } as const;

/**
 * Nhà tuyển dụng được hiện số liệu ra ngoài: không phải tin sharejob.vn nhận hồ sơ thay (thao tác là của sharejob.vn), là
 * công ty (số liệu của hộ kinh doanh là thông tin về một cá nhân, chỉ chính họ xem ở trang Thống kê), và không bị quản
 * trị viên ẩn theo yêu cầu.
 */
const SHOWN_EMPLOYER = { managed: false, businessType: "COMPANY", responseHiddenAt: null } as const;

async function readRows(where: { employerId: string } | { employer: { ownerId: string } }, now: Date): Promise<Row[]> {
  const rows = await db.jobApplication.findMany({
    where: { ...COUNTED, createdAt: { gte: windowStart(now) }, posting: where },
    select: { createdAt: true, deliveredAt: true, firstResponseAt: true },
    orderBy: { createdAt: "desc" },
    take: 5000,
  });
  // Hồ sơ tuyển hộ: đồng hồ của nhà tuyển dụng chạy từ lúc họ nhận được hồ sơ
  return rows.map((r) => ({ createdAt: r.deliveredAt ?? r.createdAt, firstResponseAt: r.firstResponseAt }));
}

/** Cho chính người đăng (trang Thống kê): mọi tin của họ, con số chính xác, không cần ngưỡng tối thiểu. */
export async function loadOwnResponseStats(ownerId: string, now: Date = new Date()): Promise<ResponseStats | null> {
  const cfg = await getSetting("jobs");
  const rows = await readRows({ employer: { ownerId } }, now);
  return responseStats(rows, now, { graceHours: cfg.employerReminderHours || DEFAULT_GRACE_HOURS, min: 1 });
}

/**
 * Điều kiện để số liệu phản hồi ra khỏi khu của người đăng (trang tin công khai, chợ việc của cộng tác viên, việc đã ứng
 * tuyển): quản trị viên bật `jobs.responseBadgeEnabled` và văn bản pháp lý đã công bố đủ mới. Trả về ngưỡng tính, hoặc
 * null khi chưa được hiện.
 */
async function loadBadgeRule(): Promise<{ graceHours: number; min: number } | null> {
  if (!hasDatabase()) return null;
  const cfg = await getSetting("jobs");
  if (!cfg.responseBadgeEnabled) return null;
  const docs = await loadApplicationDocs();
  if (!docs.ok || !badgeDocsReady(docs)) return null;
  return {
    graceHours: cfg.employerReminderHours || DEFAULT_GRACE_HOURS,
    min: Math.max(RESPONSE_BADGE_FLOOR, cfg.responseBadgeMinApplications),
  };
}

/** Cho trang tin công khai: số liệu của nhà tuyển dụng đăng tin đó, khi đủ số hồ sơ tối thiểu. */
export async function loadResponseBadge(slug: string, now: Date = new Date()): Promise<ResponseBadge | null> {
  const rule = await loadBadgeRule();
  if (!rule) return null;
  const posting = await db.jobPosting.findFirst({
    where: { slug, employer: SHOWN_EMPLOYER },
    select: { employerId: true },
  });
  if (!posting) return null;
  const stats = responseStats(await readRows({ employerId: posting.employerId }, now), now, rule);
  return stats ? toResponseBadge(stats) : null;
}

/**
 * Cho các danh sách (chợ việc của cộng tác viên, việc đã ứng tuyển): huy hiệu của nhiều tin trong hai truy vấn. Cùng điều
 * kiện và cùng cách tính với trang tin; tin không có huy hiệu (chưa đủ hồ sơ, tin nhận thay, tính năng đang tắt) thì không
 * có trong kết quả. Chỉ trả số liệu tổng hợp theo nhà tuyển dụng.
 */
export async function loadResponseBadges(
  postingIds: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, ResponseBadge>> {
  const out = new Map<string, ResponseBadge>();
  const ids = [...new Set(postingIds)];
  if (!ids.length) return out;
  const rule = await loadBadgeRule();
  if (!rule) return out;
  const postings = await db.jobPosting.findMany({
    where: { id: { in: ids }, employer: SHOWN_EMPLOYER },
    select: { id: true, employerId: true },
  });
  const employerIds = [...new Set(postings.map((p) => p.employerId))];
  if (!employerIds.length) return out;
  const rows = await db.jobApplication.findMany({
    where: { ...COUNTED, createdAt: { gte: windowStart(now) }, posting: { employerId: { in: employerIds } } },
    select: { createdAt: true, deliveredAt: true, firstResponseAt: true, posting: { select: { employerId: true } } },
    orderBy: { createdAt: "desc" },
    take: MANY_TAKE,
  });
  const byEmployer = new Map<string, Row[]>();
  for (const r of rows) {
    const list = byEmployer.get(r.posting.employerId) ?? [];
    list.push({ createdAt: r.deliveredAt ?? r.createdAt, firstResponseAt: r.firstResponseAt });
    byEmployer.set(r.posting.employerId, list);
  }
  const badges = new Map<string, ResponseBadge>();
  for (const [employerId, list] of byEmployer) {
    const stats = responseStats(list, now, rule);
    if (stats) badges.set(employerId, toResponseBadge(stats));
  }
  for (const p of postings) {
    const badge = badges.get(p.employerId);
    if (badge) out.set(p.id, badge);
  }
  return out;
}

/**
 * Cho trang Thống kê của người đăng: số liệu của họ đang ở tình trạng nào đối với người ngoài. Chỉ đọc cài đặt và hai cột
 * của hồ sơ doanh nghiệp.
 */
export async function loadOwnBadgeScope(
  ownerId: string,
): Promise<{ enabled: boolean; min: number; hidden: string[]; household: boolean }> {
  const [rule, employers] = await Promise.all([
    loadBadgeRule(),
    db.employer.findMany({
      where: { ownerId, managed: false },
      select: { name: true, businessType: true, responseHiddenAt: true },
    }),
  ]);
  return {
    enabled: rule !== null,
    min: rule?.min ?? RESPONSE_BADGE_FLOOR,
    hidden: employers.filter((e) => e.responseHiddenAt !== null).map((e) => e.name),
    household: employers.some((e) => e.businessType === "HOUSEHOLD"),
  };
}
