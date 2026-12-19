import "server-only";
import { db } from "@/lib/db";
import { resumeHref } from "@/lib/resume-path";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";

/**
 * Email báo người đăng kết quả xác minh doanh nghiệp. Là tin GIAO DỊCH (liên quan trực tiếp tới hồ sơ họ đã gửi) nên không
 * cần đồng ý nhận tin quảng cáo. Mẫu sửa ở Admin › Mẫu tin (employer_verified, employer_needs_info, employer_rejected).
 * Chỉ truyền cho mẫu tên công ty, link và lời nhắn của người duyệt; email người nhận được tra từ hồ sơ tại lúc gửi, và
 * không có mã số thuế, tên pháp lý hay thông tin người liên hệ trong biến.
 */

export type EmployerNotice =
  | { kind: "verified"; id: string; company: string }
  | { kind: "needs_info" | "rejected"; id: string; company: string; note: string };

const ONE_LINE = (text: string) => text.replace(/\s+/g, " ").trim();

/** Thuần (không DB): khoá mẫu và biến. `base` = địa chỉ gốc của website, không có "/" cuối. */
export function employerNoticeMessage(
  base: string,
  notice: EmployerNotice,
): { key: "employer_verified" | "employer_needs_info" | "employer_rejected"; vars: Record<string, string> } {
  const link = `${base}${resumeHref(`/app/doanh-nghiep/xac-minh/${notice.id}`)}`;
  if (notice.kind === "verified")
    return { key: "employer_verified", vars: { company: ONE_LINE(notice.company), link } };
  return {
    key: notice.kind === "needs_info" ? "employer_needs_info" : "employer_rejected",
    vars: { company: ONE_LINE(notice.company), link, note: ONE_LINE(notice.note) },
  };
}

/**
 * Gửi thông báo cho chủ doanh nghiệp `employerId`. Gọi SAU khi đã ghi trạng thái mới vào cơ sở dữ liệu.
 * Không bao giờ ném lỗi: gửi lỗi không được làm hỏng thao tác xác minh (lỗi gửi ghi ở MessageLog).
 */
export async function notifyEmployerOwner(
  employerId: string,
  what: { kind: "verified" } | { kind: "needs_info" | "rejected"; note: string },
): Promise<void> {
  try {
    const employer = await db.employer.findUnique({
      where: { id: employerId },
      select: { id: true, name: true, ownerId: true, managed: true, owner: { select: { status: true } } },
    });
    // Tài khoản đã khoá thì không gửi thêm email
    if (!employer || employer.managed || employer.owner.status !== "ACTIVE") return;
    const notice: EmployerNotice =
      what.kind === "verified"
        ? { kind: "verified", id: employer.id, company: employer.name }
        : { kind: what.kind, id: employer.id, company: employer.name, note: what.note };
    const { key, vars } = employerNoticeMessage(await appBaseUrl(), notice);
    await sendTransactional(employer.ownerId, key, vars);
  } catch (e) {
    console.error("[employer] không gửi được email báo kết quả xác minh:", errorSummary(e));
  }
}
