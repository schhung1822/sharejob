/**
 * Ảnh đại diện của tài khoản (hiện ở menu tài khoản và trang Tài khoản, chỉ chính người dùng thấy). Khác ảnh trên CV, nằm
 * trong hồ sơ ứng viên. Mặc định là ảnh của tài khoản Google; người dùng tải ảnh riêng lên hoặc chọn không hiện ảnh.
 * Phần thuần dùng chung cho trình duyệt và máy chủ.
 */

/** Tải ảnh riêng chỉ mở khi Điều khoản (mục 2.7) và Chính sách bảo mật đã công bố từ các bản nêu ảnh đại diện tự tải lên. */
export const AVATAR_MIN_TERMS_VERSION = "2.9.0";
export const AVATAR_MIN_PRIVACY_VERSION = "2.11.0";
/** Ảnh sau khi chuẩn hoá là ô vuông cỡ này: đủ nét cho ô 80px ở màn hình 2x và 3x. */
export const ACCOUNT_AVATAR_SIZE = 256;
export const ACCOUNT_AVATAR_MIN_SIDE = 96;
/** Nhỏ hơn giới hạn thân yêu cầu server action (`bodySizeLimit` ở next.config.ts). */
export const ACCOUNT_AVATAR_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ACCOUNT_AVATAR_MAX_STORED_BYTES = 40 * 1024;
export const ACCOUNT_AVATAR_ACCEPT = "image/png,image/jpeg,image/webp";
export const ACCOUNT_AVATAR_TOO_BIG = "Ảnh tối đa 5 MB. Bạn chọn ảnh nhỏ hơn rồi thử lại nhé.";
/** Chống tải lên liên tục (mỗi lần máy chủ phải giải mã và nén ảnh). */
export const ACCOUNT_AVATAR_MAX_PER_DAY = 10;
export const ACCOUNT_AVATAR_PATH = "/api/tai-khoan/anh";

export type AvatarKind = "custom" | "google" | "none";
export type AvatarState = { avatarAt: Date | null; avatarHidden: boolean; imageUrl: string | null };

const GOOGLE_IMAGE_HOST = /^lh[0-9]\.googleusercontent\.com$/;
const MAX_URL = 600;

/**
 * Chỉ nhận địa chỉ ảnh hồ sơ của Google (https, máy chủ lhN.googleusercontent.com). Giá trị khác trả null: địa chỉ ảnh
 * đi vào thẻ <img> của mọi trang trong khu thành viên nên không nhận tên miền tuỳ ý.
 */
export function googleImageUrl(raw: string | null | undefined): string | null {
  if (!raw || raw.length > MAX_URL) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  if (!GOOGLE_IMAGE_HOST.test(url.hostname)) return null;
  return url.toString();
}

/** Google trả ảnh 96px (đuôi `=s96-c`); đổi cỡ để ô ảnh lớn không bị vỡ nét. Địa chỉ không có đuôi cỡ thì giữ nguyên. */
export function googleImageAt(url: string, size: number): string {
  return url.replace(/=s\d+(-c)?$/, `=s${Math.round(size)}-c`);
}

export function avatarKind(state: AvatarState): AvatarKind {
  if (state.avatarAt) return "custom";
  if (!state.avatarHidden && googleImageUrl(state.imageUrl)) return "google";
  return "none";
}

/** Địa chỉ ảnh để đặt vào thẻ <img>; null thì hiện chữ cái đầu tên. `size` là cạnh ảnh cần tải (điểm ảnh thật). */
export function avatarSrc(state: AvatarState, size = 192): string | null {
  const kind = avatarKind(state);
  if (kind === "custom" && state.avatarAt) return `${ACCOUNT_AVATAR_PATH}?v=${state.avatarAt.getTime()}`;
  if (kind === "google") {
    const url = googleImageUrl(state.imageUrl);
    return url ? googleImageAt(url, size) : null;
  }
  return null;
}
