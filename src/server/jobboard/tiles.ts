/** Ảnh nền bản đồ: kiểm tra mẫu địa chỉ và dựng địa chỉ từng ô. Hàm thuần - có unit test. */

/** Khớp giới hạn thu phóng của bản đồ đường phố (job-street-map.tsx): không phục vụ ảnh nền ở mức thu nhỏ hơn. */
export const TILE_MIN_ZOOM = 11;
export const TILE_MAX_ZOOM = 18;
export const TILE_THEMES = ["light", "dark"] as const;
export type TileTheme = (typeof TILE_THEMES)[number];

/** Mẫu hợp lệ: https, không kèm tài khoản, có đủ {z} {x} {y}. */
export function isTileTemplate(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 300) return false;
  if (!/^https:\/\/[^\s/?#@]+\/\S*$/i.test(value)) return false;
  return ["{z}", "{x}", "{y}"].every((t) => value.includes(t));
}

/** Toạ độ ô nằm trong lưới của mức thu phóng z? */
export function isTileCoord(z: number, x: number, y: number): boolean {
  if (![z, x, y].every(Number.isInteger)) return false;
  if (z < TILE_MIN_ZOOM || z > TILE_MAX_ZOOM) return false;
  const n = 2 ** z;
  return x >= 0 && x < n && y >= 0 && y < n;
}

/** Hộp bao phần đất liền Việt Nam (nới nhẹ): kinh độ 102-110, vĩ độ 8-23,6. */
const SERVICE_AREA = { west: 102, east: 110, south: 8, north: 23.6 };

/**
 * Ô ảnh có chạm phần đất liền Việt Nam không? Đường tải qua máy chủ chỉ phục vụ các ô này để tên miền của mình
 * không phát ảnh nền bên thứ ba ở vùng biển, nơi cách thể hiện biển đảo nằm ngoài tầm kiểm soát.
 */
export function isTileInServiceArea(z: number, x: number, y: number): boolean {
  if (!isTileCoord(z, x, y)) return false;
  const n = 2 ** z;
  const lon = (v: number) => (v / n) * 360 - 180;
  const lat = (v: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * v) / n))) * 180) / Math.PI;
  const west = lon(x);
  const east = lon(x + 1);
  const north = lat(y);
  const south = lat(y + 1);
  return (
    east > SERVICE_AREA.west && west < SERVICE_AREA.east && north > SERVICE_AREA.south && south < SERVICE_AREA.north
  );
}

export type AttributionPart = { label: string; url: string | null };

/**
 * Dòng ghi nguồn trong cài đặt: các phần cách nhau bằng " · ", mỗi phần là chữ thường hoặc `[nhãn](https://...)`.
 * Chỉ nhận liên kết https; phần nào sai định dạng thì hiện nguyên chữ, không tạo liên kết.
 */
export function parseAttribution(text: string): AttributionPart[] {
  return text
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = /^\[([^\]]{1,80})\]\((https:\/\/[^\s)]{1,200})\)$/.exec(part);
      return m ? { label: m[1], url: m[2] } : { label: part, url: null };
    });
}

/** Đọc tham số đường dẫn "1800" hoặc "1800@2x". */
export function parseTileY(raw: string): { y: number; retina: boolean } | null {
  const m = /^(\d{1,7})(@2x)?$/.exec(raw);
  return m ? { y: Number(m[1]), retina: Boolean(m[2]) } : null;
}

export function buildTileUrl(template: string, z: number, x: number, y: number, retina = false): string | null {
  if (!isTileTemplate(template) || !isTileCoord(z, x, y)) return null;
  return template
    .replaceAll("{s}", "abc"[(x + y) % 3]!)
    .replaceAll("{z}", String(z))
    .replaceAll("{x}", String(x))
    .replaceAll("{y}", String(y))
    .replaceAll("{r}", retina ? "@2x" : "");
}

/** Mẫu địa chỉ phía trình duyệt: qua máy chủ của mình hoặc thẳng tới nhà cung cấp. */
export function clientTileTemplate(theme: TileTheme, direct: string | null): string {
  return direct ?? `/api/map/tile/${theme}/{z}/{x}/{y}{r}`;
}

/**
 * Bộ ảnh nền gửi cho trình duyệt từ cài đặt Admin. `dark = null` khi chưa cấu hình ảnh nền tối:
 * giao diện tối sẽ dùng ảnh nền sáng kèm bộ lọc màu.
 */
export function clientTiles(cfg: { tileUrl: string; tileUrlDark: string; attribution: string; proxyTiles: boolean }): {
  light: string;
  dark: string | null;
  attribution: AttributionPart[];
} {
  return {
    light: clientTileTemplate("light", cfg.proxyTiles ? null : cfg.tileUrl),
    dark: cfg.tileUrlDark ? clientTileTemplate("dark", cfg.proxyTiles ? null : cfg.tileUrlDark) : null,
    attribution: parseAttribution(cfg.attribution),
  };
}
