/**
 * Kiểm tra mẫu tin OTP đã đủ điều kiện gửi chưa (hàm thuần để test).
 * Trả null nếu dùng được, hoặc lý do tiếng Việt cho admin (ghi MessageLog / log server - không có PII).
 */

type OtpTemplateLike = {
  enabled: boolean;
  channel: "EMAIL" | "ZNS";
  subject: string | null;
  bodyHtml: string | null;
  znsTemplate: { status: string; tag: string | null; oa: { enabled: boolean } } | null;
};

/** Zalo: tag giao dịch (TRANSACTION hoặc mã 1). */
export const ZNS_TRANSACTION_TAG = /^(TRANSACTION|1)$/;
/** Zalo: template đã được duyệt / đang bật. */
export const ZNS_APPROVED_STATUS = /enable|approved|active/i;

export function otpTemplateProblem(t: OtpTemplateLike | null, channel: "EMAIL" | "ZNS"): string | null {
  if (!t) return "Chưa có mẫu tin OTP.";
  if (!t.enabled) return "Mẫu tin OTP đang tắt.";
  if (t.channel !== channel) return "Mẫu tin OTP sai kênh gửi.";
  if (channel === "EMAIL") return t.subject && t.bodyHtml ? null : "Mẫu email OTP thiếu tiêu đề hoặc nội dung.";
  const zt = t.znsTemplate;
  if (!zt) return "Mẫu ZNS OTP chưa chọn template Zalo.";
  if (!zt.oa.enabled) return "Zalo OA của mẫu ZNS OTP đang tắt.";
  if (!ZNS_TRANSACTION_TAG.test((zt.tag ?? "").trim()))
    return "Template Zalo của mẫu OTP không phải loại giao dịch (TRANSACTION). Chọn template OTP loại giao dịch trong Admin › Mẫu tin.";
  if (!ZNS_APPROVED_STATUS.test(zt.status))
    return "Template Zalo của mẫu OTP chưa được Zalo duyệt hoặc đang tắt. Đồng bộ lại template trong Admin › Kênh gửi.";
  return null;
}
