/** Hàm thuần dùng chung server + client cho trang Kết nối AI (không import DB). */

export type KeyState = "active" | "expired" | "suspended" | "revoked";

export type KeyView = {
  id: string;
  name: string;
  prefix: string;
  state: KeyState;
  statusReason: string | null;
  statusChangedLabel: string | null;
  createdLabel: string;
  expiresLabel: string | null;
  lastUsedLabel: string | null;
  lastClient: string | null;
  totalCalls: number;
  usedToday: number;
  dailyLimit: number;
};

export const KEY_STATE_LABELS: Record<KeyState, string> = {
  active: "Đang hoạt động",
  expired: "Hết hạn",
  suspended: "Tạm khoá",
  revoked: "Đã thu hồi",
};

export function keyState(
  k: { status: "ACTIVE" | "SUSPENDED" | "REVOKED"; expiresAt: Date | null },
  now: Date = new Date(),
): KeyState {
  if (k.status === "REVOKED") return "revoked";
  if (k.status === "SUSPENDED") return "suspended";
  if (k.expiresAt && k.expiresAt.getTime() <= now.getTime()) return "expired";
  return "active";
}

/** URL hiển thị khi chưa bấm "Hiện": chỉ có phần đầu của khoá. */
export function maskedConnectionUrl(endpoint: string, prefix: string): string {
  return `${endpoint}?key=${prefix}••••••••••••`;
}

/** Tỉ lệ đã dùng (0-100) cho thanh tiến độ. */
export function usagePercent(used: number, limit: number): number {
  if (limit <= 0) return 100;
  return Math.min(100, Math.round((used / limit) * 100));
}

export const URL_PLACEHOLDER = "<URL kết nối của bạn>";

/** Thay chỗ trống `<URL>` trong đoạn mã hướng dẫn bằng URL thật (hoặc placeholder). */
export function fillUrl(snippet: string, url: string | null): string {
  return snippet.split("<URL>").join(url ?? URL_PLACEHOLDER);
}
