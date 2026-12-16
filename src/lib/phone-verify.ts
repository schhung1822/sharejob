/**
 * Xác minh số điện thoại cho ứng viên và cộng tác viên (đợt 4 của docs/roles-onboarding.md).
 * Module thuần (không chạm DB), dùng ở cả máy chủ lẫn trình duyệt, có unit test.
 *
 * Số đã xác minh là thuộc tính của TÀI KHOẢN (`User.verifiedPhoneEnc`), không phải của một vai trò: xác minh một lần
 * dùng cho cả Kết nối AI lẫn khu ứng viên / cộng tác viên. Cơ chế gửi mã (OTP qua Zalo ZNS) nằm ở `src/server/verification`.
 */
import type { AccountRole } from "@/lib/account-role";

/**
 * Bản Chính sách bảo mật tối thiểu (đã công bố) để mở xác minh số điện thoại ở khu ứng viên / cộng tác viên: bản này nêu
 * mục đích xác minh tài khoản (ngoài Kết nối AI). Thấp hơn thì không gửi mã và không nhắc xác minh, tránh ghi nhận đồng
 * ý với văn bản chưa nói gì về việc đó. Luồng xác minh riêng của Kết nối AI không phụ thuộc hằng số này.
 */
export const PHONE_VERIFY_MIN_DOC_VERSION = "1.6.0";

/** Khoá mẫu tin ZNS gửi mã xác minh số điện thoại (khớp `OTP_TEMPLATE_KEYS.ZNS` ở `deliver.ts`, có test canh). */
export const PHONE_OTP_TEMPLATE_KEY = "phone_otp";

/** Trang xác minh số điện thoại (trang chung cho mọi vai trò, xem `roleForPath`). */
export const PHONE_VERIFY_PATH = "/app/xac-minh-sdt";

/** Vai trò được mời xác minh số điện thoại. Doanh nghiệp xác minh bằng hồ sơ pháp lý nên không nằm trong đợt này. */
export const PHONE_VERIFY_ROLES: readonly AccountRole[] = ["CANDIDATE", "COLLABORATOR"];

export function phoneVerifyAppliesTo(role: AccountRole): boolean {
  return PHONE_VERIFY_ROLES.includes(role);
}

/** Mục đích của lần gửi mã: Kết nối AI (luồng cũ) hoặc xác minh tài khoản (đợt 4). */
export type PhonePurpose = "mcp" | "account";

export const PHONE_VERIFY_CLOSED_MESSAGE = "Xác minh số điện thoại chưa mở. Bạn không cần làm gì lúc này.";
export const PHONE_VERIFY_BUDGET_MESSAGE =
  "Hôm nay hệ thống đã gửi nhiều mã xác minh. Bạn thử lại vào ngày mai nhé, hoặc liên hệ hỗ trợ nếu cần gấp.";
export const PHONE_CONSENT_STALE_MESSAGE =
  "Nội dung đồng ý vừa được cập nhật. Bạn tải lại trang rồi đọc và tích lại nhé.";

/**
 * Câu đồng ý hiển thị cạnh ô tích ở trang xác minh tài khoản. Một nguồn cho form và máy chủ: form gửi kèm mã băm của câu
 * đã hiển thị, máy chủ dựng lại câu này, từ chối nếu khác, và lưu mã băm vào bản ghi đồng ý (`ConsentRecord.contentHash`).
 * Sửa chữ ở đây thì người dùng đang mở form cũ phải tải lại và đồng ý lại, và phải sửa Chính sách bảo mật cho khớp.
 */
export function accountPhoneConsentText(companyName: string): string {
  return (
    `Tôi đồng ý để ${companyName} xử lý số điện thoại này nhằm xác minh tài khoản và bảo đảm mỗi số chỉ dùng cho một ` +
    "tài khoản. Đây là số điện thoại của chính tôi. Mã xác minh được gửi qua Zalo (Công ty Cổ phần VNG). Số này không " +
    "hiện trên CV, không gửi cho AI, không gửi cho nhà tuyển dụng hay doanh nghiệp và không dùng để gửi tin quảng cáo. " +
    "Số được lưu đến khi tôi gỡ số hoặc xoá tài khoản. Số đã xác minh cũng đủ điều kiện để tôi dùng Kết nối AI nếu tôi " +
    "muốn. Tôi có thể gỡ số bất cứ lúc nào để rút đồng ý."
  );
}
