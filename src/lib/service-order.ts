import { z } from "zod";
import { normalizeVnPhone } from "@/lib/employer-verify";
import { containsIdNumber } from "@/lib/sensitive-id";

/**
 * Đơn đặt tuyển dụng khu công nghiệp gửi từ trang "Nhà tuyển dụng" (phần thuần, dùng ở cả hai phía).
 * Người gửi không cần tài khoản; thông tin chỉ dùng để liên hệ về đơn, tự xoá sau `recruiting.orderRetentionDays` ngày.
 */

export const ORDER_PLANS = ["worker", "technician"] as const;
export type OrderPlan = (typeof ORDER_PLANS)[number];
export const ORDER_PLAN_LABELS: Record<OrderPlan, string> = {
  worker: "Lao động phổ thông",
  technician: "Kỹ thuật viên",
};

export const ORDER_STATUSES = ["NEW", "CONTACTED", "CLOSED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  NEW: "Mới",
  CONTACTED: "Đã liên hệ",
  CLOSED: "Đã đóng",
};

/** Chính sách bảo mật phải đã công bố từ bản nói về đơn đặt thì form mới mở. */
export const ORDER_MIN_PRIVACY_VERSION = "2.1.0";
export const ORDER_LIMITS = { perIpPerDay: 3, perDay: 100 } as const;
export const ORDER_DETAIL_MAX = 500;
export const ORDER_MAX_HEADS = 10_000;

export function orderConsentText(input: { controller: string; retentionDays: number }): string {
  return `Tôi đồng ý để ${input.controller} lưu họ tên, số điện thoại, email tôi nhập cùng nội dung đơn này và liên hệ về đơn; nếu người liên hệ là người khác, tôi đã được người đó đồng ý. Thông tin không dùng để quảng cáo, được xoá sau ${input.retentionDays} ngày, và tôi có thể yêu cầu xoá sớm hơn. Tôi đã đọc Chính sách bảo mật.`;
}

const text = (max: number) => z.string().trim().max(max, `Tối đa ${max} ký tự.`);
const noIdNumber = (s: z.ZodString) =>
  s.refine((v) => !containsIdNumber(v), "Không nhập số CCCD/CMND hay hộ chiếu vào ô này.");

export const serviceOrderSchema = z.object({
  plan: z.enum(ORDER_PLANS, "Chọn nhóm cần tuyển."),
  companyName: noIdNumber(text(120).min(2, "Nhập tên công ty.")),
  contactName: noIdNumber(text(80).min(2, "Nhập họ tên người liên hệ.")),
  phone: z
    .string()
    .trim()
    .max(30)
    .refine(
      (v) => /^[\d\s.+()-]+$/.test(v) && /^0\d{9}$/.test(normalizeVnPhone(v)),
      "Nhập số điện thoại hoặc Zalo gồm 10 số.",
    ),
  email: z.union([z.literal(""), z.email("Email chưa đúng.").max(120)]).default(""),
  headcount: z.coerce
    .number("Nhập số người cần tuyển.")
    .int("Nhập số nguyên.")
    .min(1, "Nhập số người cần tuyển.")
    .max(ORDER_MAX_HEADS, "Số người quá lớn, bạn ghi trong phần mô tả."),
  provinceSlug: z.string().min(1, "Chọn tỉnh/thành.").max(80),
  detail: noIdNumber(text(ORDER_DETAIL_MAX)).default(""),
  consent: z.literal(true, "Bạn cần đồng ý thì mới gửi được đơn."),
  /** Câu đồng ý đang hiển thị: máy chủ dựng lại và từ chối nếu khác */
  consentText: z.string().max(1000),
  /** Bẫy bot: người thật không thấy ô này */
  website: z.string().max(200).default(""),
});
export type ServiceOrderInput = z.input<typeof serviceOrderSchema>;

export function orderMinHeads(plan: OrderPlan, cfg: { workerMinHeads: number; technicianMinHeads: number }): number {
  return plan === "worker" ? cfg.workerMinHeads : cfg.technicianMinHeads;
}
