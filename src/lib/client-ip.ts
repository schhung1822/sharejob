/**
 * IP người dùng thật. Khi chạy sau Cloudflare (Tunnel hoặc proxy), đặt TRUST_CF_HEADERS=true
 * để dùng CF-Connecting-IP. Chỉ bật khi cổng web KHÔNG mở trực tiếp ra Internet (script cài đặt tự đặt).
 */
type HeaderGetter = { get(name: string): string | null };

export function clientIp(h: HeaderGetter): string | null {
  if (process.env.TRUST_CF_HEADERS === "true") {
    const cf = h.get("cf-connecting-ip")?.trim();
    if (cf) return cf;
  }
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}
