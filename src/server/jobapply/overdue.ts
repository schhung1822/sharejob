import "server-only";
import { db } from "@/lib/db";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { errorSummary } from "@/lib/utils";
import { getPublishedDoc } from "@/server/legal";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";
import { getSetting } from "@/server/settings";

const HOUR_MS = 3_600_000;
/** Chính sách bảo mật phải đã công bố từ bản nói về việc báo nhân sự khi hồ sơ chờ quá lâu. */
export const OVERDUE_MIN_DOC_VERSION = "2.7.0";

/** Số giờ chờ đang áp dụng; 0 = đang tắt hoặc chính sách chưa đủ mới. */
async function activeHours(): Promise<number> {
  const hours = (await getSetting("jobs")).staffEscalateHours;
  if (!hours) return 0;
  const privacy = await getPublishedDoc("PRIVACY");
  return privacy && isDocVersionAtLeast(privacy.version, OVERDUE_MIN_DOC_VERSION) ? hours : 0;
}

/** Hồ sơ chờ lâu hơn chừng này không còn trong danh sách cần nhắc: nhắc cũng quá muộn cho ứng viên. */
const MAX_AGE_HOURS = 24 * 30;

/**
 * Hồ sơ doanh nghiệp chưa trả lời quá `jobs.staffEscalateHours` giờ: nhân viên sharejob.vn nhắc doanh nghiệp. Chỉ có tin,
 * công ty và số hồ sơ - không đọc tên hay CV ứng viên. Hồ sơ qua bước duyệt tính từ lúc được chuyển cho doanh nghiệp. Tin
 * sharejob.vn nhận thay không nằm ở đây vì chính sharejob.vn giữ hồ sơ.
 */
function overdueWhere(now: Date, hours: number) {
  const age = {
    lte: new Date(now.getTime() - hours * HOUR_MS),
    gt: new Date(now.getTime() - Math.max(MAX_AGE_HOURS, hours * 2) * HOUR_MS),
  };
  return {
    status: { in: ["SUBMITTED" as const, "VIEWED" as const] },
    heldAt: null,
    OR: [{ deliveredAt: null, createdAt: age }, { deliveredAt: age }],
    applicant: { status: "ACTIVE" as const },
    posting: { employer: { managed: false, verifiedAt: { not: null }, owner: { status: "ACTIVE" as const } } },
  };
}

export type OverduePosting = {
  postingId: string;
  title: string;
  company: string;
  employerId: string;
  count: number;
  /** Trong đó số hồ sơ do cộng tác viên giới thiệu (có phí, nên gọi trước) */
  referred: number;
  oldest: Date;
};

/** Các tin cần nhắc, tin có hồ sơ chờ lâu nhất đứng trước. Tắt (0 giờ) thì trả danh sách rỗng. */
export async function listOverduePostings(now = new Date()): Promise<{ hours: number; rows: OverduePosting[] }> {
  const hours = await activeHours();
  if (!hours) return { hours, rows: [] };
  const apps = await db.jobApplication.findMany({
    where: overdueWhere(now, hours),
    take: 2000,
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      deliveredAt: true,
      referral: { select: { revokedAt: true } },
      posting: { select: { id: true, title: true, employer: { select: { id: true, name: true } } } },
    },
  });
  const byPosting = new Map<string, OverduePosting>();
  for (const a of apps) {
    const since = a.deliveredAt ?? a.createdAt;
    const row = byPosting.get(a.posting.id) ?? {
      postingId: a.posting.id,
      title: a.posting.title,
      company: a.posting.employer.name,
      employerId: a.posting.employer.id,
      count: 0,
      referred: 0,
      oldest: since,
    };
    row.count++;
    if (a.referral && !a.referral.revokedAt) row.referred++;
    if (since < row.oldest) row.oldest = since;
    byPosting.set(a.posting.id, row);
  }
  return { hours, rows: [...byPosting.values()].sort((a, b) => a.oldest.getTime() - b.oldest.getTime()) };
}

/**
 * Chạy trong `dailyMaintenance()`: một email gộp gửi hộp thư hỗ trợ khi có hồ sơ MỚI quá hạn (mỗi hồ sơ báo một lần, đánh
 * dấu `staffAlertAt` trước khi gửi). Trả về số hồ sơ vừa báo.
 */
export async function alertStaffOfOverdue(now: Date): Promise<number> {
  const [hours, site] = await Promise.all([activeHours(), getSetting("site")]);
  const to = site.supportEmail.trim();
  if (!hours || !to) return 0;
  const marked = await db.jobApplication.updateMany({
    where: { ...overdueWhere(now, hours), staffAlertAt: null },
    data: { staffAlertAt: now },
  });
  if (!marked.count) return 0;
  try {
    const { rows } = await listOverduePostings(now);
    await sendTransactional(
      // Email gửi hộp thư chung, không gắn với tài khoản nào
      "system",
      "application_overdue",
      {
        count: String(marked.count),
        postings: String(rows.length),
        hours: String(hours),
        link: `${await appBaseUrl()}/admin/tin-tuyen-dung/cho-phan-hoi`,
      },
      { toEmail: to },
    );
  } catch (e) {
    console.error("[jobapply] không gửi được email báo hồ sơ chờ quá lâu:", errorSummary(e));
  }
  return marked.count;
}
