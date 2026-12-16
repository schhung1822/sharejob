/**
 * Xác minh danh tính bằng số CCCD (đợt 5): hộ kinh doanh và cộng tác viên. Dùng chung cho máy chủ và trình duyệt (form,
 * hàng chờ), không chứa logic đọc/ghi dữ liệu.
 *
 * Đây là ngoại lệ DUY NHẤT của quy tắc "không thu số CCCD" (xem CLAUDE.md mục 7): số chỉ nhập vào đúng hai ô chuyên dụng
 * dưới đây, kèm đồng ý riêng; mọi ô văn bản tự do vẫn bị `sensitive-id.ts` chặn.
 */
import { z } from "zod";

/**
 * Bản Điều khoản dịch vụ VÀ Chính sách bảo mật tối thiểu (đã công bố) để mở hai bước nhập số CCCD: bản 1.6.0 là bản đầu
 * tiên nêu việc thu thập này (mục đích, căn cứ đồng ý, người xem, thời hạn lưu). Thấp hơn thì bước này đóng và máy chủ từ
 * chối, tránh ghi nhận đồng ý với văn bản chưa nói gì về việc đó.
 */
export const IDENTITY_MIN_DOC_VERSION = "1.6.0";
export const IDENTITY_DOCS_OUTDATED_MESSAGE =
  "Bước này chưa mở vì Điều khoản dịch vụ và Chính sách bảo mật đang được cập nhật. Bạn quay lại sau nhé.";
export const IDENTITY_CONSENT_STALE_MESSAGE =
  "Nội dung đồng ý vừa được cập nhật. Bạn tải lại trang, đọc lại rồi gửi nhé.";

export const ID_NUMBER_FORMAT_MESSAGE =
  "Số CCCD gồm đúng 12 chữ số (bắt đầu bằng 0). Số CMND 9 số và hộ chiếu không nhận.";

/** "012 345 678 901" / "012.345.678.901" → "012345678901"; không đúng định dạng CCCD → null. */
export function normalizeIdNumber(raw: string): string | null {
  if (!/^[\d\s.-]+$/.test(raw)) return null;
  const digits = raw.replace(/[\s.-]/g, "");
  return /^0\d{11}$/.test(digits) ? digits : null;
}

/** "012345678901" → "•••••••••901" - chỉ để người xem nhận ra mình đã nhập, không đủ để dùng lại số. */
export function maskIdNumber(digits: string): string {
  return `${"•".repeat(Math.max(0, digits.length - 3))}${digits.slice(-3)}`;
}

/** Ô số CCCD trong form: chỉ kiểm tra định dạng, để trống được (nơi dùng quyết định có bắt buộc không). */
export const idNumberField = z
  .string()
  .trim()
  .max(20, ID_NUMBER_FORMAT_MESSAGE)
  .refine((v) => v === "" || normalizeIdNumber(v) !== null, ID_NUMBER_FORMAT_MESSAGE)
  .default("");

// ---- Hộ kinh doanh ------------------------------------------------------------------------------------------------------

export const BUSINESS_TYPES = ["COMPANY", "HOUSEHOLD"] as const;
export type BusinessType = (typeof BUSINESS_TYPES)[number];
export const BUSINESS_TYPE_LABELS: Record<BusinessType, string> = {
  COMPANY: "Doanh nghiệp / công ty",
  HOUSEHOLD: "Hộ kinh doanh",
};

/**
 * Câu đồng ý riêng khi chủ hộ nhập số CCCD. Mã băm của đúng chuỗi này (có tên pháp nhân và số ngày lưu tối đa) được lưu
 * cùng `ConsentRecord` `HOUSEHOLD_ID`; máy chủ dựng lại và từ chối nếu khác bản người dùng đã đọc. Sửa chữ ở đây là đổi nội
 * dung đồng ý: người dùng phải đồng ý lại và Chính sách bảo mật phải khớp.
 */
export function householdIdConsentText(company: string, maxDays: number): string {
  return `Đây là số CCCD của chính tôi, chủ hộ kinh doanh này. Tôi đồng ý để ${company} lưu số này (đã mã hoá) chỉ để đối chiếu với đăng ký hộ kinh doanh. Chỉ chủ sở hữu hệ thống xem được và mỗi lần xem đều được ghi nhật ký. Số được xoá ngay khi hồ sơ được xử lý xong, hoặc sau tối đa ${maxDays} ngày nếu chưa xử lý; sau đó chỉ còn dấu vết "đã đối chiếu" và mã băm một chiều để phát hiện một số dùng cho nhiều hồ sơ. Số này không hiển thị công khai, không gửi cho AI hay nhà tuyển dụng, không dùng cho tin quảng cáo.`;
}

export const HOUSEHOLD_ID_HINT =
  "Hộ kinh doanh không có mã số thuế doanh nghiệp: mã số thuế của chủ hộ trùng số CCCD. Bạn nhập số CCCD của chủ hộ để quản trị viên đối chiếu với đăng ký hộ kinh doanh.";

/** Lời báo khi hồ sơ đã gửi mà không còn số CCCD nào được lưu (đã xoá sau khi xử lý, hoặc quá hạn lưu). */
export const HOUSEHOLD_ID_GONE_NOTE =
  "Số CCCD không còn được lưu (đã xoá sau khi xử lý hoặc quá hạn lưu). Bạn nhập lại số khi gửi xác minh.";

/** Lời báo cho người đăng khi hồ sơ hộ kinh doanh đã được đối chiếu xong và số đã bị xoá. */
export const HOUSEHOLD_ID_DELETED_NOTE =
  "Số CCCD đã được đối chiếu và xoá khỏi hệ thống. Nếu cần xác minh lại, bạn nhập số lại khi gửi.";

// ---- Cộng tác viên ------------------------------------------------------------------------------------------------------

/**
 * Câu đồng ý riêng khi cộng tác viên nhập họ tên và số CCCD (mã băm lưu cùng `ConsentRecord` `COLLABORATOR_ID`).
 */
export function collaboratorIdConsentText(company: string, maxMonths: number): string {
  return `Đây là họ tên và số CCCD của chính tôi. Tôi đồng ý để ${company} lưu (đã mã hoá) để đối chiếu danh tính của tôi trước khi chi trả, khi chương trình cộng tác viên có chi trả, và để phát hiện một số CCCD bị dùng cho nhiều tài khoản (bằng một mã băm một chiều đi kèm). Chỉ chủ sở hữu hệ thống xem được và mỗi lần xem đều được ghi nhật ký. Thông tin này không hiển thị công khai, không gửi cho AI hay nhà tuyển dụng, không dùng cho tin quảng cáo. Thông tin tự xoá sau tối đa ${maxMonths} tháng kể từ lúc tôi nhập nếu tôi chưa xoá trước; tôi xoá được bất cứ lúc nào, và ${company} cũng xoá khi tôi đổi vai trò hoặc xoá tài khoản.`;
}

export const COLLABORATOR_ID_FULLNAME_MESSAGE = "Nhập họ tên đúng như trên CCCD (2 đến 80 ký tự).";

export const COLLABORATOR_STATUS_LABELS = {
  SUBMITTED: "Đã nhập, chờ đối chiếu",
  VERIFIED: "Đã đối chiếu",
} as const;

/** Lời báo khi bước nhập số CCCD đang đóng (theo lý do trong `loadIdentityGate`). */
export function identityClosedMessage(reason: "disabled" | "docs" | "company"): string {
  if (reason === "docs") return IDENTITY_DOCS_OUTDATED_MESSAGE;
  if (reason === "company")
    return "Bước này chưa mở vì thông tin đơn vị vận hành sharejob.vn chưa được cập nhật. Bạn quay lại sau nhé.";
  return "Bước này chưa mở. Bạn quay lại sau nhé.";
}

/**
 * Cái form hộ kinh doanh cần biết: bước nhập số CCCD đang mở không, câu đồng ý hiện hành và mã băm của nó (máy chủ so lại
 * với bản của mình khi nhận form), số ngày tối đa số được lưu chờ xử lý.
 */
export type HouseholdGateView =
  { open: true; consentText: string; consentHash: string; maxDays: number } | { open: false };
