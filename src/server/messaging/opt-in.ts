/**
 * Mẫu của các email TỰ CHỌN: người nhận tự bật ở một mục riêng (không phải chiến dịch, không phải tin giao dịch), gửi bằng
 * `sendOptInEmail`. Các mẫu này không chọn được cho chiến dịch (chiến dịch có đồng ý, chân thư và link huỷ khác) và không
 * tính vào hạn mức tin giới thiệu mỗi ngày / mỗi tuần của chiến dịch (người tự bật báo việc hằng ngày không vì thế mà
 * bị loại khỏi chiến dịch).
 */
export const OPT_IN_TEMPLATE_KEYS: readonly string[] = ["collaborator_job_alert"];

export const isOptInTemplate = (key: string | null | undefined): boolean =>
  typeof key === "string" && OPT_IN_TEMPLATE_KEYS.includes(key);
