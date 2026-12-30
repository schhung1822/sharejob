import "server-only";
import { db } from "@/lib/db";
import { decrypt, encrypt } from "@/lib/crypto";
import {
  ACCOUNT_AVATAR_MAX_STORED_BYTES,
  ACCOUNT_AVATAR_MAX_UPLOAD_BYTES,
  ACCOUNT_AVATAR_MIN_SIDE,
  ACCOUNT_AVATAR_SIZE,
  ACCOUNT_AVATAR_TOO_BIG,
  AVATAR_MIN_PRIVACY_VERSION,
  AVATAR_MIN_TERMS_VERSION,
} from "@/lib/avatar";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { hasDatabase } from "@/lib/runtime";
import { normalizeImage, type ImageSpec } from "@/server/image";
import { getPublishedDoc } from "@/server/legal";

/**
 * Ảnh đại diện của tài khoản. Chỉ chính người dùng xem (menu tài khoản, trang Tài khoản): không đưa cho nhà tuyển dụng,
 * cộng tác viên, quản trị viên, AI, MCP hay chiến dịch, không in lên CV (`tests/unit/account-avatar.test.ts` canh).
 * KHÔNG đặt trong file "use server": các hàm này nhận mã người dùng từ nơi gọi, không tự kiểm tra quyền.
 */

const SPEC: ImageSpec = {
  name: "Ảnh đại diện",
  width: ACCOUNT_AVATAR_SIZE,
  height: ACCOUNT_AVATAR_SIZE,
  min: ACCOUNT_AVATAR_MIN_SIDE,
  maxBytes: ACCOUNT_AVATAR_MAX_STORED_BYTES,
  maxUpload: ACCOUNT_AVATAR_MAX_UPLOAD_BYTES,
  tooBig: ACCOUNT_AVATAR_TOO_BIG,
  cover: true,
};

/**
 * Tải ảnh riêng chỉ mở khi Điều khoản và Chính sách bảo mật đã công bố bản nêu việc này. Dùng ảnh Google, bỏ ảnh riêng và chọn không
 * hiện ảnh KHÔNG đi qua cổng này (ảnh Google đã có trong chính sách từ đầu; bỏ ảnh luôn phải làm được).
 */
export async function avatarUploadOpen(): Promise<boolean> {
  if (!hasDatabase()) return false;
  const [terms, privacy] = await Promise.all([getPublishedDoc("TERMS"), getPublishedDoc("PRIVACY")]);
  return Boolean(
    terms &&
    privacy &&
    isDocVersionAtLeast(terms.version, AVATAR_MIN_TERMS_VERSION) &&
    isDocVersionAtLeast(privacy.version, AVATAR_MIN_PRIVACY_VERSION),
  );
}

/** Chuẩn hoá ảnh (WebP 256x256, bỏ EXIF, không giữ tệp gốc) rồi lưu mã hoá. Trả thời điểm lưu để dựng địa chỉ ảnh. */
export async function saveAvatar(userId: string, input: Uint8Array): Promise<Date> {
  const image = await normalizeImage(input, SPEC);
  const dataEnc = encrypt(image.data.toString("base64"));
  const now = new Date();
  await db.$transaction([
    db.userAvatar.upsert({
      where: { userId },
      create: { userId, dataEnc, createdAt: now },
      update: { dataEnc, createdAt: now },
    }),
    db.user.update({ where: { id: userId }, data: { avatarAt: now, avatarHidden: false } }),
  ]);
  return now;
}

/** Xoá ảnh riêng. `hidden` đúng thì không hiện cả ảnh Google (chỉ còn chữ cái đầu tên). */
export async function clearAvatar(userId: string, hidden: boolean): Promise<void> {
  await db.$transaction([
    db.userAvatar.deleteMany({ where: { userId } }),
    db.user.update({ where: { id: userId }, data: { avatarAt: null, avatarHidden: hidden } }),
  ]);
}

/** Ảnh riêng của CHÍNH người gọi (nơi gọi đã xác định người dùng từ phiên đăng nhập). */
export async function readAvatar(userId: string): Promise<{ data: Buffer; at: Date } | null> {
  const row = await db.userAvatar.findUnique({ where: { userId }, select: { dataEnc: true, createdAt: true } });
  if (!row) return null;
  return { data: Buffer.from(decrypt(row.dataEnc), "base64"), at: row.createdAt };
}
