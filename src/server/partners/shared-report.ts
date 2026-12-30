import "server-only";
import { hmac } from "@/lib/crypto";
import { db } from "@/lib/db";
import { PARTNERS } from "@/lib/handbook";
import { maskStats, monthStartVn } from "@/lib/partners";
import { hasDatabase } from "@/lib/runtime";
import { loadPartnerReportGate, partnerStats } from "./report";

/**
 * Báo cáo mở bằng link riêng (không đăng nhập). Trang và tệp CSV đều đi qua đây: sai mã = không tồn tại, cổng đóng =
 * không trả số nào. Chỉ tính người đã đồng ý, cộng dồn đến hết tháng trước, và chỉ trả số ĐÃ LÀM MỜ - số đầy đủ
 * không bao giờ ra khỏi hàm này.
 */
export async function loadSharedReport(key: string) {
  if (!hasDatabase() || !/^[A-Za-z0-9_-]{20,64}$/.test(key)) return null;
  const found = await db.partnerReportKey.findUnique({ where: { keyHash: hmac(key) }, select: { slug: true } });
  const partner = found && PARTNERS.find((p) => p.slug === found.slug);
  if (!partner) return null;
  const before = monthStartVn();
  const gate = await loadPartnerReportGate();
  if (!gate.open) return { partner, before, minGroup: gate.minGroup, stats: null };
  const stats = maskStats(await partnerStats(partner.slug, { before, consentedOnly: true }), gate.minGroup);
  return { partner, before, minGroup: gate.minGroup, stats };
}
