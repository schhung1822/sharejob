import { isFilled } from "@/lib/setting-filled";

/**
 * Nút "Đăng ký dùng thử tuyển hộ": chỉ dẫn sang Zalo (nếu Admin điền link https) hoặc mở thư gửi email công ty với
 * nội dung điền sẵn. Trang web không thu và không lưu thông tin của người bấm.
 */
export function trialLink(url: string, email: string): { href: string; external: boolean } | null {
  if (/^https:\/\/\S+$/.test(url.trim())) return { href: url.trim(), external: true };
  if (!isFilled(email)) return null;
  const subject = encodeURIComponent("Đăng ký dùng thử tuyển hộ");
  const body = encodeURIComponent("Họ tên:\nSố điện thoại / Zalo:\nVị trí cần tuyển:\nSố lượng cần tuyển:\n");
  return { href: `mailto:${email}?subject=${subject}&body=${body}`, external: false };
}
