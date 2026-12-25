import "server-only";
import { db } from "@/lib/db";
import { resumeHref } from "@/lib/resume-path";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";

const STATUS_TEXT = {
  rejected: "chưa được duyệt",
  removed: "đã được gỡ khỏi trang công khai",
  image: "có một ảnh vừa bị xoá",
} as const;
const ONE_LINE = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Email báo người đăng kết quả duyệt trang giới thiệu công ty (tin giao dịch, mẫu company_page_approved và
 * company_page_rejected ở Admin › Mẫu tin). Gọi SAU khi đã ghi trạng thái mới. Không bao giờ ném lỗi.
 */
export async function notifyCompanyPage(
  employerId: string,
  what: { kind: "approved" } | { kind: "rejected" | "removed" | "image"; note: string },
): Promise<void> {
  try {
    const e = await db.employer.findUnique({
      where: { id: employerId },
      select: { name: true, slug: true, ownerId: true, managed: true, owner: { select: { status: true } } },
    });
    if (!e || e.managed || e.owner.status !== "ACTIVE") return;
    const base = await appBaseUrl();
    const company = ONE_LINE(e.name);
    if (what.kind === "approved")
      return await sendTransactional(e.ownerId, "company_page_approved", {
        company,
        link: `${base}/cong-ty/${e.slug}`,
      });
    await sendTransactional(e.ownerId, "company_page_rejected", {
      company,
      statusText: STATUS_TEXT[what.kind],
      reason: ONE_LINE(what.note),
      link: `${base}${resumeHref(`/app/doanh-nghiep/trang-cong-ty/${employerId}`)}`,
    });
  } catch (err) {
    console.error("[company] không gửi được email báo kết quả duyệt trang:", errorSummary(err));
  }
}
