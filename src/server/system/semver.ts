/**
 * Semver cho cập nhật theo git tag (thuần - dùng được cả server, client và test).
 * Tag hợp lệ: v1.4.0, 1.4.0, v2.0.0-rc.1. Regex phải giống deploy/updater/ref.mjs và deploy/update.sh.
 */
export const TAG_RE = /^v?\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
export const MAX_TAG_LENGTH = 64;

export type Semver = { tag: string; major: number; minor: number; patch: number; pre: string[] };

export function isValidTag(v: unknown): v is string {
  return typeof v === "string" && v.length > 0 && v.length <= MAX_TAG_LENGTH && TAG_RE.test(v);
}

export function parseSemver(tag: string): Semver | null {
  if (!isValidTag(tag)) return null;
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-(.+))?$/.exec(tag);
  if (!m) return null;
  const nums = [m[1], m[2], m[3]].map(Number);
  if (nums.some((n) => !Number.isSafeInteger(n))) return null;
  const pre = m[4] ? m[4].split(".") : [];
  if (pre.some((p) => p === "")) return null; // "1.0.0-rc..1"
  return { tag, major: nums[0], minor: nums[1], patch: nums[2], pre };
}

export const isPrerelease = (v: Semver) => v.pre.length > 0;

function comparePre(a: string[], b: string[]): number {
  // Không có pre-release > có pre-release (1.0.0 > 1.0.0-rc.1)
  if (!a.length || !b.length) return a.length === b.length ? 0 : a.length ? -1 : 1;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] === undefined) return -1;
    if (b[i] === undefined) return 1;
    const an = /^\d+$/.test(a[i]);
    const bn = /^\d+$/.test(b[i]);
    if (an && bn) {
      const d = Number(a[i]) - Number(b[i]);
      if (d) return Math.sign(d);
    } else if (an !== bn)
      return an ? -1 : 1; // số < chữ
    else if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
}

/** <0 nếu a cũ hơn b, 0 nếu bằng (v1.2.0 == 1.2.0), >0 nếu a mới hơn. */
export function compareSemver(a: Semver, b: Semver): number {
  return (
    Math.sign(a.major - b.major) ||
    Math.sign(a.minor - b.minor) ||
    Math.sign(a.patch - b.patch) ||
    comparePre(a.pre, b.pre)
  );
}

/** Lọc tag hợp lệ, bỏ trùng, sắp xếp mới nhất trước. Mặc định ẩn pre-release. */
export function sortTags(tags: string[], opts: { includePrerelease?: boolean } = {}): Semver[] {
  const seen = new Set<string>();
  const out: Semver[] = [];
  for (const t of tags) {
    const v = parseSemver(t);
    if (!v || seen.has(t)) continue;
    if (isPrerelease(v) && !opts.includePrerelease) continue;
    seen.add(t);
    out.push(v);
  }
  // Cùng giá trị (v1.2.0 và 1.2.0): ưu tiên tag có "v" cho ổn định
  return out.sort((a, b) => compareSemver(b, a) || (a.tag < b.tag ? 1 : a.tag > b.tag ? -1 : 0));
}
