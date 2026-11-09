import type { ActionResult } from "@/lib/action";

/** Thông báo khi không gọi được server action (mất mạng, server khởi động lại...). */
export const NETWORK_ERROR = "Không kết nối được máy chủ. Bạn kiểm tra mạng rồi thử lại nhé.";

/**
 * Gọi server action và KHÔNG BAO GIỜ reject: lỗi mạng được đổi thành ActionResult lỗi
 * để người gọi luôn reset trạng thái đang xử lý và hiện lỗi (toastResult / lỗi tại chỗ).
 */
export async function safeCall<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch {
    return { ok: false, error: NETWORK_ERROR };
  }
}
