/**
 * IP người dùng thật. Khi chạy sau Cloudflare (Tunnel hoặc proxy), đặt TRUST_CF_HEADERS=true
 * để dùng CF-Connecting-IP. Chỉ bật khi cổng web KHÔNG mở trực tiếp ra Internet (script cài đặt tự đặt).
 *
 * X-Forwarded-For: lấy phần tử CUỐI (do reverse proxy gần nhất - nginx `$proxy_add_x_forwarded_for`
 * hoặc Caddy - thêm vào). Phần tử đầu do trình duyệt tự gửi được nên giả mạo được (lách hạn mức theo IP,
 * ghi IP giả vào bằng chứng đồng ý).
 */
type HeaderGetter = { get(name: string): string | null };

/** Chỉ nhận chuỗi giống địa chỉ IPv4/IPv6 - không ghi rác do client tự đặt vào DB/log. */
const IP_LIKE = /^[0-9a-fA-F:.]{2,45}$/;

function validIp(v: string | null | undefined): string | null {
  const s = v?.trim();
  return s && IP_LIKE.test(s) ? s : null;
}

export function clientIp(h: HeaderGetter): string | null {
  if (process.env.TRUST_CF_HEADERS === "true") {
    const cf = validIp(h.get("cf-connecting-ip"));
    if (cf) return cf;
  }
  const xff = h.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",");
    const last = validIp(parts[parts.length - 1]);
    if (last) return last;
  }
  return validIp(h.get("x-real-ip"));
}
