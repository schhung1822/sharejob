import "server-only";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { rejectReasonLabel } from "@/lib/payout";
import { resumeHref } from "@/lib/resume-path";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";
import { hitRateLimit } from "@/server/rate-limit";
import { getSetting } from "@/server/settings";

/**
 * Email giao dịch cho cộng tác viên (và hộp thư hỗ trợ khi có yêu cầu rút). Là tin GIAO DỊCH: liên quan trực tiếp tới
 * chương trình họ đã đăng ký nên không cần đồng ý nhận tin quảng cáo; bật tắt ở Admin › Cài đặt › Ví và rút tiền.
 * KHÔNG email nào mang số tiền, tài khoản ngân hàng, tên người được giới thiệu hay tên công việc: người nhận xem trong
 * tài khoản. Riêng email "tài khoản nhận tiền vừa thay đổi" luôn gửi (cảnh báo bảo mật), không theo công tắc.
 * Không hàm nào ném lỗi: gửi lỗi không được làm hỏng thao tác chính.
 */

export type CollaboratorNotice =
  | { kind: "approved" }
  | { kind: "suspended" }
  | { kind: "rejected" }
  | { kind: "placement" }
  | { kind: "invite_used"; review: boolean }
  | { kind: "review_approved" }
  | { kind: "review_rejected" }
  | { kind: "direct_invite" }
  | { kind: "progress"; status: string }
  | { kind: "withdrawal_paid" }
  | { kind: "withdrawal_rejected"; reason: string }
  | { kind: "payee_changed" };

const TRACK = "/app/cong-tac-vien/ung-vien";
/** Bước đáng báo; "Đã xem" không báo vì diễn ra tự động. */
const PROGRESS_TEXT: Record<string, string> = {
  SHORTLISTED: "đã vào danh sách rút gọn",
  INTERVIEW: "được mời phỏng vấn",
  OFFERED: "đã nhận đề nghị làm việc",
  HIRED: "được nhận việc",
  REJECTED: "chưa phù hợp với nhà tuyển dụng",
};

type Message = {
  key: "collaborator_update" | "withdrawal_update" | "payee_changed";
  path: string;
  vars: Record<string, string>;
};

/** Thuần (không DB): mẫu, trang đích và biến cho từng loại thông báo. */
export function collaboratorNoticeMessage(notice: CollaboratorNotice): Message {
  switch (notice.kind) {
    case "approved":
      return {
        key: "collaborator_update",
        path: "/app/cong-tac-vien/viec-lam",
        vars: {
          statusText: "Đăng ký cộng tác viên của bạn đã được duyệt. Bạn chọn việc và tạo link giới thiệu được rồi.",
        },
      };
    case "suspended":
      return {
        key: "collaborator_update",
        path: "/app/cong-tac-vien",
        vars: {
          statusText:
            "Tài khoản cộng tác viên của bạn đang tạm khoá: link ngừng ghi nhận giới thiệu mới và chưa rút được tiền. Khoản hoa hồng đã chốt vẫn giữ nguyên.",
        },
      };
    case "rejected":
      return {
        key: "collaborator_update",
        path: "/app/cong-tac-vien",
        vars: {
          statusText: "Đăng ký cộng tác viên của bạn chưa được duyệt. Bạn xem lại thông tin rồi đăng ký lại được.",
        },
      };
    case "placement":
      return {
        key: "collaborator_update",
        path: "/app/cong-tac-vien/hoa-hong",
        vars: {
          statusText:
            "Một người bạn giới thiệu đã được ghi nhận đi làm. Lịch hoa hồng theo từng mốc đã có trong mục Hoa hồng.",
        },
      };
    case "invite_used":
      return {
        key: "collaborator_update",
        path: TRACK,
        vars: {
          statusText: notice.review
            ? "Một người bạn mời đã đồng ý và nộp hồ sơ. sharejob.vn đang xem lời giới thiệu trước khi chuyển cho nhà tuyển dụng."
            : "Một người bạn mời đã đồng ý và nộp hồ sơ. Hồ sơ đã tới nhà tuyển dụng.",
        },
      };
    case "review_approved":
      return {
        key: "collaborator_update",
        path: TRACK,
        vars: { statusText: "Một hồ sơ tuyển hộ của bạn đã được duyệt và chuyển cho nhà tuyển dụng." },
      };
    case "review_rejected":
      return {
        key: "collaborator_update",
        path: TRACK,
        vars: {
          statusText: "Một hồ sơ tuyển hộ của bạn chưa được chuyển cho nhà tuyển dụng. Bạn xem lý do trong tài khoản.",
        },
      };
    case "direct_invite":
      return {
        key: "collaborator_update",
        path: "/app/cong-tac-vien/tuyen-ho",
        vars: { statusText: "sharejob.vn mời bạn nhận một việc tuyển hộ. Việc này đã mở sẵn cho bạn." },
      };
    case "progress":
      return {
        key: "collaborator_update",
        path: TRACK,
        vars: { statusText: `Một hồ sơ tuyển hộ của bạn ${PROGRESS_TEXT[notice.status] ?? "có cập nhật mới"}.` },
      };
    case "withdrawal_paid":
      return {
        key: "withdrawal_update",
        path: "/app/cong-tac-vien/vi",
        vars: {
          statusText: "đã được chuyển khoản",
          detail:
            "Tiền về tài khoản tuỳ ngân hàng, thường trong ngày làm việc. Số tiền và thuế đã khấu trừ có trong mục Ví.",
        },
      };
    case "withdrawal_rejected":
      return {
        key: "withdrawal_update",
        path: "/app/cong-tac-vien/vi",
        vars: {
          statusText: "chưa được chi",
          detail: `Lý do: ${rejectReasonLabel(notice.reason) || "sharejob.vn sẽ liên hệ bạn"}. Khoản hoa hồng vẫn còn trong ví, bạn xử lý xong thì gửi yêu cầu lại.`,
        },
      };
    case "payee_changed":
      return { key: "payee_changed", path: "/app/cong-tac-vien/vi", vars: {} };
  }
}

export async function notifyCollaborator(userId: string, notice: CollaboratorNotice): Promise<void> {
  try {
    const user = await db.user.findUnique({ where: { id: userId }, select: { status: true, emailEnc: true } });
    if (user?.status !== "ACTIVE") return;
    // Cảnh báo đổi tài khoản nhận tiền là tin bảo mật: không theo công tắc thông báo
    const security = notice.kind === "payee_changed";
    if (!security && !(await getSetting("payout")).notifyCollaborator) return;
    const { key, path, vars } = collaboratorNoticeMessage(notice);
    // Tin bảo mật gửi thẳng về email ĐĂNG NHẬP: email liên hệ trong hồ sơ CV do chính người dùng (hoặc kẻ chiếm tài
    // khoản) sửa được nên không dùng làm nơi nhận cảnh báo
    const login = security ? decryptOptional(user.emailEnc) : null;
    await sendTransactional(
      userId,
      key,
      { ...vars, link: `${await appBaseUrl()}${resumeHref(path)}` },
      login ? { toEmail: login } : {},
    );
  } catch (e) {
    console.error("[collaborator] không gửi được email báo cộng tác viên:", errorSummary(e));
  }
}

/** Hồ sơ tuyển hộ sang bước mới: tối đa 3 email mỗi hồ sơ mỗi ngày, theo công tắc riêng. */
export async function notifyProgress(referral: { id: string; collaboratorId: string }, status: string): Promise<void> {
  try {
    if (!PROGRESS_TEXT[status] || !(await getSetting("headhunt")).notifyProgress) return;
    if (!(await hitRateLimit(`hh-progress:${referral.id}`, "day", 3)).ok) return;
    await notifyCollaborator(referral.collaboratorId, { kind: "progress", status });
  } catch (e) {
    console.error("[collaborator] progress", errorSummary(e));
  }
}

const HOUR_MS = 3_600_000;

/** Hồ sơ tuyển hộ chờ duyệt: báo hộp thư hỗ trợ, tối đa một email mỗi giờ cho mỗi tin. Không tên ai trong email. */
export async function notifyStaffOfReview(userId: string, posting: { id: string; title: string }): Promise<void> {
  try {
    const to = (await getSetting("site")).supportEmail.trim();
    if (!to) return;
    const hour = Math.floor(Date.now() / HOUR_MS);
    if (!(await hitRateLimit(`hh-review:${posting.id}:${hour}`, "day", 1)).ok) return;
    await sendTransactional(
      userId,
      "headhunt_review",
      {
        jobTitle: posting.title.replace(/\s+/g, " ").trim(),
        link: `${await appBaseUrl()}/admin/cong-tac-vien?tab=duyet-ho-so`,
      },
      { toEmail: to },
    );
  } catch (e) {
    console.error("[collaborator] không gửi được email báo hồ sơ chờ duyệt:", errorSummary(e));
  }
}

/** Nhắc hằng ngày: hồ sơ chờ duyệt đã quá mục tiêu xử lý, gộp theo tin. Trả về số tin đã nhắc. */
export async function remindStaffOfReviews(now: Date): Promise<number> {
  const { reviewSlaHours } = await getSetting("headhunt");
  const rows = await db.referral.findMany({
    where: {
      review: "PENDING",
      revokedAt: null,
      consentAt: { lt: new Date(now.getTime() - reviewSlaHours * HOUR_MS) },
      application: { heldAt: { not: null }, applicant: { status: "ACTIVE" } },
    },
    take: 200,
    select: {
      collaboratorId: true,
      application: { select: { postingId: true, posting: { select: { title: true } } } },
    },
  });
  const byPosting = new Map(rows.map((r) => [r.application.postingId, r]));
  for (const [id, r] of byPosting)
    await notifyStaffOfReview(r.collaboratorId, { id, title: r.application.posting.title });
  return byPosting.size;
}

/** Báo hộp thư hỗ trợ có yêu cầu rút mới. Email không có số tiền, tên hay tài khoản. */
export async function notifyStaffOfWithdrawal(userId: string): Promise<void> {
  try {
    const [cfg, site] = await Promise.all([getSetting("payout"), getSetting("site")]);
    const to = site.supportEmail.trim();
    if (!cfg.notifyStaff || !to) return;
    await sendTransactional(
      userId,
      "withdrawal_request",
      { link: `${await appBaseUrl()}/admin/cong-tac-vien?tab=rut-tien` },
      { toEmail: to },
    );
  } catch (e) {
    console.error("[collaborator] không gửi được email báo yêu cầu rút:", errorSummary(e));
  }
}
