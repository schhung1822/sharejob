import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";
import { foldVi } from "@/lib/utils";

/**
 * Mã hoá PII cấp trường - AES-256-GCM.
 * Định dạng: v{keyVersion}:{iv b64}:{tag b64}:{cipher b64}
 * Khoá: DATA_ENCRYPTION_KEY (32 byte base64). Xoay khoá: thêm DATA_ENCRYPTION_KEY_V{n} cho phiên bản cũ.
 */

function keyFor(version: number): Buffer {
  const current = Number(process.env.DATA_ENCRYPTION_KEY_VERSION ?? "1");
  const raw = version === current ? process.env.DATA_ENCRYPTION_KEY : process.env[`DATA_ENCRYPTION_KEY_V${version}`];
  if (!raw) throw new Error(`Thiếu khoá mã hoá cho phiên bản ${version}`);
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("DATA_ENCRYPTION_KEY phải là 32 byte (base64)");
  return key;
}

export function currentKeyVersion(): number {
  return Number(process.env.DATA_ENCRYPTION_KEY_VERSION ?? "1");
}

export function encrypt(plain: string): string {
  const version = currentKeyVersion();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyFor(version), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v${version}:${iv.toString("base64")}:${tag.toString("base64")}:${enc.toString("base64")}`;
}

const IV_BYTES = 12;
const TAG_BYTES = 16;

export function decrypt(payload: string): string {
  const [v, ivB, tagB, encB] = payload.split(":");
  if (!v?.startsWith("v") || !ivB || !tagB || encB === undefined) throw new Error("Dữ liệu mã hoá không hợp lệ");
  const version = Number(v.slice(1));
  const iv = Buffer.from(ivB, "base64");
  const tag = Buffer.from(tagB, "base64");
  // Bắt buộc tag đủ 16 byte: GCM chấp nhận tag ngắn (4-15 byte) nếu không chỉ định - dễ bị giả mạo.
  if (!Number.isInteger(version) || version < 1 || iv.length !== IV_BYTES || tag.length !== TAG_BYTES)
    throw new Error("Dữ liệu mã hoá không hợp lệ");
  const decipher = createDecipheriv("aes-256-gcm", keyFor(version), iv, { authTagLength: TAG_BYTES });
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(encB, "base64")), decipher.final()]).toString("utf8");
}

export function encryptOptional(plain: string | null | undefined): string | null {
  return plain ? encrypt(plain) : null;
}

export function decryptOptional(payload: string | null | undefined): string | null {
  return payload ? decrypt(payload) : null;
}

export function encryptJson(value: unknown): string {
  return encrypt(JSON.stringify(value));
}

export function decryptJson<T = unknown>(payload: string | null | undefined): T | null {
  return payload ? (JSON.parse(decrypt(payload)) as T) : null;
}

/** HMAC-SHA256 để tra cứu (email, SĐT, token tên) mà không lưu dạng rõ. */
export function hmac(value: string): string {
  const key = process.env.DATA_HMAC_KEY;
  if (!key) throw new Error("Thiếu DATA_HMAC_KEY");
  return createHmac("sha256", Buffer.from(key, "base64")).update(value).digest("hex");
}

/** Bỏ dấu + chữ thường + trim (giữ tên export cho nơi gọi cũ). */
export function normalizeVi(s: string): string {
  return foldVi(s).trim();
}

export function emailHash(email: string): string {
  return hmac(`email:${email.trim().toLowerCase()}`);
}

/** Chuẩn hoá SĐT Việt Nam về dạng nội địa 0xxxxxxxxx (+84 / 84 / 0084 / "+84 0..." đều về cùng một dạng → cùng hash). */
export function normalizePhone(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0084")) digits = digits.slice(2);
  if (!digits.startsWith("84")) return digits;
  const rest = digits.slice(2);
  return rest.startsWith("0") ? rest : `0${rest}`;
}

export function phoneHash(phone: string): string {
  return hmac(`phone:${normalizePhone(phone)}`);
}

export function nameTokens(name: string): string[] {
  return Array.from(
    new Set(
      normalizeVi(name)
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => hmac(`name:${t}`)),
    ),
  );
}

export function nameTokenQuery(query: string): string[] {
  return normalizeVi(query)
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => hmac(`name:${t}`));
}

/** Pseudonym ổn định cho chủ thể dữ liệu, giữ lại trên log sau khi xoá tài khoản. */
export function subjectRef(userId: string): string {
  return `sub_${hmac(`subject:${userId}`).slice(0, 24)}`;
}

export function maskEmail(email: string): string {
  const [u, d] = email.split("@");
  if (!u || !d) return "•••";
  return `${u.slice(0, 2)}•••@${d}`;
}

export function maskPhone(phone: string): string {
  const p = normalizePhone(phone);
  return p.length > 4 ? `${p.slice(0, 3)}••••${p.slice(-3)}` : "•••";
}

export function randomToken(bytes = 24): string {
  return randomBytes(bytes).toString("base64url");
}
