import "server-only";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { rejectReasonLabel } from "@/lib/payout";
import { resumeHref } from "@/lib/resume-path";
import { errorSummary } from "@/lib/utils";
import { appBaseUrl } from "@/server/mcp/url";
import { sendTransactional } from "@/server/messaging/transactional";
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
  | { kind: "placement" }
  | { kind: "withdrawal_paid" }
  | { kind: "withdrawal_rejected"; reason: string }
  | { kind: "payee_changed" };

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
    case "placement":
      return {
        key: "collaborator_update",
        path: "/app/cong-tac-vien/hoa-hong",
        vars: {
          statusText:
            "Một người bạn giới thiệu đã được ghi nhận đi làm. Lịch hoa hồng theo từng mốc đã có trong mục Hoa hồng.",
        },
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
