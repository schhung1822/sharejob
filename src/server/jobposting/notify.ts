import "server-only";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";

/**
 * Email báo người đăng khi tin được duyệt, bị từ chối hoặc bị gỡ. Là tin GIAO DỊCH (liên quan trực tiếp tới tin họ
 * đã gửi) nên không cần đồng ý nhận tin quảng cáo. Mẫu sửa ở Admin › Mẫu tin (job_approved, job_rejected).
 * Chỉ truyền cho mẫu những gì mẫu cần (tên vị trí, link, hạn, lý do); không đưa email người nhận hay nội dung tin
 * vào biến - email được tra từ hồ sơ tại lúc gửi.
 */

export type PostingNotice =
  | { kind: "approved"; slug: string; title: string; deadline: Date }
  | { kind: "rejected"; id: string; title: string; reason: string; takenDown: boolean };

const ONE_LINE = (text: string) => text.replace(/\s+/g, " ").trim();

/** Thuần (không DB): khoá mẫu và biến cho từng loại thông báo. `base` = địa chỉ gốc của website, không có "/" cuối. */
export function postingNoticeMessage(
  base: string,
  notice: PostingNotice,
): { key: "job_approved" | "job_rejected"; vars: Record<string, string> } {
  if (notice.kind === "approved")
    return {
      key: "job_approved",
      vars: {
        jobTitle: ONE_LINE(notice.title),
        link: `${base}/viec-lam/${notice.slug}`,
        deadline: formatDate(notice.deadline),
      },
    };
  return {
    key: "job_rejected",
    vars: {
      jobTitle: ONE_LINE(notice.title),
      link: `${base}/app/tin-tuyen-dung/${notice.id}`,
      reason: ONE_LINE(notice.reason),
      statusText: notice.takenDown ? "đã được gỡ khỏi trang việc làm" : "chưa được duyệt",
    },
  };
}

/**
 * Gửi thông báo cho chủ tin `postingId`. Gọi SAU khi đã ghi trạng thái mới vào cơ sở dữ liệu.
 * Không bao giờ ném lỗi: gửi lỗi không được làm hỏng thao tác duyệt (lỗi gửi ghi ở MessageLog).
 */
export async function notifyPoster(
  postingId: string,
  what: { kind: "approved" } | { kind: "rejected"; reason: string; takenDown: boolean },
): Promise<void> {
  try {
    const posting = await db.jobPosting.findUnique({
      where: { id: postingId },
      select: {
        id: true,
        slug: true,
        title: true,
        deadline: true,
        employer: { select: { ownerId: true, owner: { select: { status: true } } } },
      },
    });
    // Tài khoản đã khoá thì không gửi thêm email
    if (!posting || posting.employer.owner.status !== "ACTIVE") return;
    let notice: PostingNotice;
    if (what.kind === "approved") {
      if (!posting.deadline) return;
      notice = { kind: "approved", slug: posting.slug, title: posting.title, deadline: posting.deadline };
    } else {
      notice = {
        kind: "rejected",
        id: posting.id,
        title: posting.title,
        reason: what.reason,
        takenDown: what.takenDown,
      };
    }
    const { key, vars } = postingNoticeMessage(await appBaseUrl(), notice);
    await sendTransactional(posting.employer.ownerId, key, vars);
  } catch (e) {
    console.error("[jobposting] không gửi được email báo người đăng:", errorSummary(e));
  }
}
