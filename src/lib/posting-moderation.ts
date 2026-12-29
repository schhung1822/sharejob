/** Phần thuần của việc duyệt tin tuyển dụng: lý do soạn sẵn và chuyển sang tin kế. */

export const REJECT_REASON_MIN_CHARS = 5;
export const REJECT_REASON_MAX_CHARS = 300;
const PRESET_LIMIT = 12;
const LABEL_MAX = 48;

/** Câu đầu (tới dấu chấm) làm tên nút, cả dòng được điền vào ô lý do. Sửa ở Admin › Cài đặt › Tin tuyển dụng. */
export const DEFAULT_POSTING_REJECT_REASONS = [
  "Mô tả còn sơ sài. Bạn bổ sung nhiệm vụ cụ thể, yêu cầu và quyền lợi rồi gửi lại.",
  "Có yêu cầu về giới tính, tuổi hoặc ngoại hình. Bạn bỏ các yêu cầu này rồi gửi lại.",
  "Yêu cầu ứng viên nộp tiền hoặc đặt cọc. Bạn bỏ nội dung này rồi gửi lại.",
  "Có liên hệ hoặc đường dẫn nhận hồ sơ riêng. Ứng viên chỉ nộp qua sharejob.vn, bạn bỏ phần này rồi gửi lại.",
  "Chưa đối chiếu được công ty. Bạn kiểm tra lại tên công ty và website rồi gửi lại.",
  "Lương hoặc nơi làm việc chưa rõ. Bạn sửa cho khớp với nội dung tin rồi gửi lại.",
  "Tin trùng. Công ty đã có tin cho vị trí này, bạn sửa tin đó thay vì đăng thêm.",
];

/** Mỗi dòng một lý do; bỏ dòng trống, dòng quá ngắn hoặc quá dài và dòng lặp. */
export function parsePresetReasons(text: string): string[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length >= REJECT_REASON_MIN_CHARS && line.length <= REJECT_REASON_MAX_CHARS);
  return [...new Set(lines)].slice(0, PRESET_LIMIT);
}

export function presetLabel(reason: string): string {
  const first = reason.split(/[.!?](?:\s|$)/)[0]!.trim();
  return first.length > LABEL_MAX ? `${first.slice(0, LABEL_MAX - 1).trimEnd()}…` : first;
}

/**
 * Nối một lý do soạn sẵn vào chữ đang có. Trả null khi lý do đã có trong ô hoặc nối vào sẽ quá dài - không tự cắt hay
 * ghi đè chữ người duyệt đã gõ.
 */
export function appendReason(current: string, preset: string): string | null {
  const text = current.trim();
  if (text.includes(preset)) return null;
  // Chữ gõ dở chưa có dấu câu thì thêm dấu chấm, không dính liền vào lý do chèn sau
  const lead = text && !/[.!?…:;,]$/.test(text) ? `${text}.` : text;
  const next = lead ? `${lead} ${preset}` : preset;
  return next.length > REJECT_REASON_MAX_CHARS ? null : next;
}

/** Tin chờ duyệt đứng sau tin đang xem (hết danh sách thì quay lại đầu); null khi không còn tin nào khác. */
export function nextPendingId(items: ReadonlyArray<{ id: string; status: string }>, currentId: string): string | null {
  const at = items.findIndex((item) => item.id === currentId);
  const rest = at < 0 ? items : [...items.slice(at + 1), ...items.slice(0, at)];
  return rest.find((item) => item.status === "PENDING")?.id ?? null;
}
