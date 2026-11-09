/**
 * Kiểm tra dữ liệu POST /update của bộ cập nhật (tách riêng để kiểm thử được - tests/unit/system-update.test.ts).
 * Tag hợp lệ: semver có thể có tiền tố "v" và hậu tố pre-release (v1.4.0, 1.4.0, v2.0.0-rc.1).
 * Regex phải giống TAG_RE trong src/server/system/semver.ts và TAG_RE trong deploy/update.sh.
 * Tag KHÔNG BAO GIỜ được nối vào câu lệnh shell - chỉ truyền qua biến môi trường UPDATE_REF.
 */
export const TAG_RE = /^v?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
export const MAX_REF_LENGTH = 64;

/** @param {unknown} v */
export function isValidRef(v) {
  return typeof v === "string" && v.length > 0 && v.length <= MAX_REF_LENGTH && TAG_RE.test(v);
}

/**
 * Đọc body JSON `{ requestedBy?, ref? }`. Thiếu `ref` (hoặc null/"") = để update.sh tự chọn tag mới nhất.
 * @param {string} raw
 * @returns {{ ok: true, requestedBy: string | null, ref: string | null } | { ok: false, error: string }}
 */
export function parseUpdateBody(raw) {
  let body;
  try {
    body = JSON.parse(raw || "{}");
  } catch {
    return { ok: false, error: "Dữ liệu gửi lên không phải JSON." };
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Dữ liệu không hợp lệ." };
  const by = typeof body.requestedBy === "string" ? body.requestedBy.slice(0, 200) : null;
  const ref = body.ref;
  if (ref === undefined || ref === null || ref === "") return { ok: true, requestedBy: by, ref: null };
  if (!isValidRef(ref)) return { ok: false, error: "Tag phiên bản không hợp lệ (dạng v1.2.3)." };
  return { ok: true, requestedBy: by, ref };
}
