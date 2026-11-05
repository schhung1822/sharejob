import { createHash } from "node:crypto";

/**
 * Chuẩn hoá + băm SHA-256 định danh theo yêu cầu Meta CAPI / TikTok Events API.
 * Chỉ dùng khi admin bật "Gửi định danh đã băm" (mặc định TẮT).
 */

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function normalizeEmailForAds(email: string): string | null {
  const e = email.trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
}

/** SĐT Việt Nam → chỉ chữ số kèm mã quốc gia 84, không dấu +, không số 0 đầu (chuẩn Meta). */
export function normalizePhoneDigitsVN(phone: string): string | null {
  let d = phone.replace(/\D/g, "");
  if (!d) return null;
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("84")) d = d.slice(2);
  d = d.replace(/^0+/, "");
  if (d.length < 8 || d.length > 11) return null;
  return `84${d}`;
}

/** Meta: em, ph = SHA-256 hex của giá trị đã chuẩn hoá. */
export function metaHashedIdentifiers(input: {
  email?: string | null;
  phone?: string | null;
  externalId?: string | null;
}) {
  const out: { em?: string[]; ph?: string[]; external_id?: string[] } = {};
  const em = input.email ? normalizeEmailForAds(input.email) : null;
  if (em) out.em = [sha256(em)];
  const ph = input.phone ? normalizePhoneDigitsVN(input.phone) : null;
  if (ph) out.ph = [sha256(ph)];
  if (input.externalId) out.external_id = [sha256(input.externalId)];
  return out;
}

/** TikTok: email chuẩn hoá; phone theo E.164 (+84...) rồi SHA-256. */
export function tiktokHashedIdentifiers(input: {
  email?: string | null;
  phone?: string | null;
  externalId?: string | null;
}) {
  const out: { email?: string; phone?: string; external_id?: string } = {};
  const em = input.email ? normalizeEmailForAds(input.email) : null;
  if (em) out.email = sha256(em);
  const ph = input.phone ? normalizePhoneDigitsVN(input.phone) : null;
  if (ph) out.phone = sha256(`+${ph}`);
  if (input.externalId) out.external_id = sha256(input.externalId);
  return out;
}
