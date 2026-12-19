import "server-only";
import { db } from "@/lib/db";
import { resumeHref } from "@/lib/resume-path";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";
import { getSetting } from "@/server/settings";

/**
 * Email giao dịch của tuyển hộ. Chỉ có tên tin, công ty, trạng thái và link: không tên ứng viên, không mức phí.
 * Không bao giờ ném lỗi: gửi lỗi không được làm hỏng thao tác.
 */

const ONE_LINE = (text: string) => text.replace(/\s+/g, " ").trim();

export type ServiceNotice = "approved" | "confirm" | "rejected" | "needs_verification";

/** Cụm nối sau "Tin ... của bạn". */
export const SERVICE_NOTICE_TEXT: Record<ServiceNotice, string> = {
  approved: "đã được mở tuyển hộ",
  confirm: "cần bạn đồng ý mức phí trước khi mở tuyển hộ",
  rejected: "chưa được nhận tuyển hộ",
  needs_verification: "đã được sharejob.vn soạn theo đề nghị của bạn và đang chờ bạn gửi hồ sơ xác minh doanh nghiệp",
};

async function readPosting(postingId: string) {
  return db.jobPosting.findUnique({
    where: { id: postingId },
    select: {
      title: true,
      employer: { select: { name: true, ownerId: true, managed: true, owner: { select: { status: true } } } },
    },
  });
}

/** Báo doanh nghiệp (chủ tin). */
export async function notifyServiceOwner(postingId: string, what: ServiceNotice): Promise<void> {
  try {
    const posting = await readPosting(postingId);
    // Doanh nghiệp chưa có tài khoản thì không có hộp thư để báo ở đây
    if (!posting || posting.employer.managed || posting.employer.owner.status !== "ACTIVE") return;
    const path = what === "needs_verification" ? "/app/doanh-nghiep/xac-minh" : `/app/tin-tuyen-dung/${postingId}/tuyen-ho`;
    await sendTransactional(posting.employer.ownerId, "recruit_update", {
      jobTitle: ONE_LINE(posting.title),
      company: ONE_LINE(posting.employer.name),
      statusText: SERVICE_NOTICE_TEXT[what],
      link: `${await appBaseUrl()}${resumeHref(path)}`,
    });
  } catch (e) {
    console.error("[recruiting] không gửi được email báo doanh nghiệp:", errorSummary(e));
  }
}

/** Báo hộp thư hỗ trợ có đề nghị tuyển hộ mới. */
export async function notifyPlatformOfRequest(postingId: string): Promise<void> {
  try {
    const to = (await getSetting("site")).supportEmail.trim();
    const posting = await readPosting(postingId);
    if (!to || !posting) return;
    await sendTransactional(
      posting.employer.ownerId,
      "recruit_request",
      {
        jobTitle: ONE_LINE(posting.title),
        company: ONE_LINE(posting.employer.name),
        link: `${await appBaseUrl()}/admin/cong-tac-vien?tab=yeu-cau`,
      },
      { toEmail: to },
    );
  } catch (e) {
    console.error("[recruiting] không gửi được email báo đề nghị mới:", errorSummary(e));
  }
}
