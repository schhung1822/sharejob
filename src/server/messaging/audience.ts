/**
 * Lọc người nhận chiến dịch - hàm thuần, có unit test.
 * Thứ tự: khớp phân khúc → (marketing) đã đồng ý kênh → (lọc theo nhu cầu tìm việc) đã đồng ý riêng → có liên hệ hợp lệ → không bị huỷ đăng ký → chưa vượt tần suất.
 */

export type AudienceUser = {
  id: string;
  marketingEmail: boolean;
  marketingZns: boolean;
  emailHash: string | null; // hash email nhận tin (email công việc nếu có, không thì email đăng nhập)
  phoneHash: string | null;
  /** Đã tự bật "Gợi ý theo nhu cầu tìm việc" (đồng ý riêng MARKETING_PERSONALIZED). */
  interestMarketing?: boolean;
};

export type SkipReason = "no_contact" | "suppressed" | "over_limit";

export type AudienceResult = {
  matched: number;
  consented: number;
  noContact: number;
  suppressed: number;
  overLimit: number;
  final: Array<{ userId: string; toHash: string }>;
  skipped: Array<{ userId: string; toHash: string; reason: SkipReason }>;
};

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  no_contact: "Không có thông tin liên hệ hợp lệ",
  suppressed: "Đã huỷ đăng ký",
  over_limit: "Vượt giới hạn tần suất",
};

export function selectRecipients(
  users: AudienceUser[],
  opts: {
    channel: "EMAIL" | "ZNS";
    purpose: "TRANSACTIONAL" | "MARKETING";
    suppressed: Set<string>;
    dayCounts: Map<string, number>;
    weekCounts: Map<string, number>;
    maxPerDay: number;
    maxPerWeek: number;
    /** Bộ lọc dùng điều kiện nhu cầu tìm việc → chỉ người đã bật "Gợi ý theo nhu cầu tìm việc". */
    requireInterestConsent?: boolean;
  },
): AudienceResult {
  const res: AudienceResult = {
    matched: users.length,
    consented: 0,
    noContact: 0,
    suppressed: 0,
    overLimit: 0,
    final: [],
    skipped: [],
  };
  const marketing = opts.purpose === "MARKETING";
  const seen = new Set<string>();
  for (const u of users) {
    if (marketing && !(opts.channel === "EMAIL" ? u.marketingEmail : u.marketingZns)) continue;
    if (opts.requireInterestConsent && !u.interestMarketing) continue;
    res.consented++;
    const toHash = opts.channel === "EMAIL" ? u.emailHash : u.phoneHash;
    if (!toHash) {
      res.noContact++;
      res.skipped.push({ userId: u.id, toHash: "none", reason: "no_contact" });
      continue;
    }
    if (marketing && opts.suppressed.has(toHash)) {
      res.suppressed++;
      res.skipped.push({ userId: u.id, toHash, reason: "suppressed" });
      continue;
    }
    if (
      marketing &&
      ((opts.maxPerDay > 0 && (opts.dayCounts.get(u.id) ?? 0) >= opts.maxPerDay) ||
        (opts.maxPerWeek > 0 && (opts.weekCounts.get(u.id) ?? 0) >= opts.maxPerWeek))
    ) {
      res.overLimit++;
      res.skipped.push({ userId: u.id, toHash, reason: "over_limit" });
      continue;
    }
    // Hai tài khoản trùng một địa chỉ nhận - chỉ gửi một lần
    if (seen.has(toHash)) continue;
    seen.add(toHash);
    res.final.push({ userId: u.id, toHash });
  }
  return res;
}
