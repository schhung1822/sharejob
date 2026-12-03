/**
 * Sinh hình bản đồ 34 tỉnh/thành (sau sắp xếp đơn vị hành chính 01/07/2025) cho bản đồ việc làm.
 *
 * Nguồn: Natural Earth 10m admin-1 (public domain)
 *   https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_10m_admin_1_states_provinces.geojson
 * Chạy: node scripts/build-vn-map.mjs <file geojson Natural Earth> [file .ts đầu ra] [file .svg xem thử]
 *
 * Các bước: lọc Việt Nam → gộp 63 tỉnh cũ thành 34 (bỏ cạnh chung trong cùng nhóm) → chiếu phẳng →
 * làm gọn theo từng đoạn biên (hai tỉnh kề nhau dùng chung đúng một đường, không hở, không chồng) → path SVG.
 * Hoàng Sa (Đà Nẵng) và Trường Sa (Khánh Hòa) không có trong dữ liệu nguồn nên được thêm thủ công
 * dưới dạng điểm đánh dấu - bản đồ Việt Nam hiển thị cho người dùng phải có hai quần đảo này.
 */
import { readFileSync, writeFileSync } from "node:fs";

const [, , input, outTs = "src/components/jobs/vn-map-data.ts", outSvg] = process.argv;
if (!input) {
  console.error("Thiếu đường dẫn file geojson Natural Earth. Xem hướng dẫn ở đầu file.");
  process.exit(1);
}

/** slug tỉnh mới (khớp prisma/seed/provinces.ts) → mã ISO 3166-2 của các tỉnh cũ */
const GROUPS = {
  "ha-noi": ["HN"],
  "ho-chi-minh": ["SG", "57", "43"],
  "hai-phong": ["HP", "61"],
  "da-nang": ["DN", "27"],
  hue: ["26"],
  "can-tho": ["CT", "52", "73"],
  "tuyen-quang": ["07", "03"],
  "cao-bang": ["04"],
  "lai-chau": ["01"],
  "lao-cai": ["02", "06"],
  "thai-nguyen": ["69", "53"],
  "dien-bien": ["71"],
  "lang-son": ["09"],
  "son-la": ["05"],
  "phu-tho": ["68", "70", "14"],
  "bac-ninh": ["56", "54"],
  "quang-ninh": ["13"],
  "hung-yen": ["66", "20"],
  "ninh-binh": ["18", "63", "67"],
  "thanh-hoa": ["21"],
  "nghe-an": ["22"],
  "ha-tinh": ["23"],
  "quang-tri": ["25", "24"],
  "quang-ngai": ["29", "28"],
  "gia-lai": ["30", "31"],
  "khanh-hoa": ["34", "36"],
  "lam-dong": ["35", "72", "40"],
  "dak-lak": ["33", "32"],
  "dong-nai": ["39", "58"],
  "tay-ninh": ["37", "41"],
  "vinh-long": ["49", "50", "51"],
  "dong-thap": ["45", "46"],
  "ca-mau": ["59", "55"],
  "an-giang": ["44", "47"],
};

/** Toạ độ gần đúng (vĩ độ, kinh độ) của một số đảo chính - chỉ để đánh dấu vị trí quần đảo. */
const ISLANDS = [
  {
    key: "hoang-sa",
    name: "Quần đảo Hoàng Sa",
    province: "da-nang",
    points: [
      [16.83, 112.33],
      [16.98, 112.27],
      [16.67, 112.73],
      [16.53, 111.61],
      [16.05, 111.77],
      [15.78, 111.2],
    ],
  },
  {
    key: "truong-sa",
    name: "Quần đảo Trường Sa",
    province: "khanh-hoa",
    points: [
      [11.43, 114.33],
      [10.38, 114.48],
      [10.18, 114.37],
      [9.89, 114.33],
      [8.97, 113.7],
      [8.86, 114.65],
      [8.85, 112.23],
      [8.64, 111.92],
      [8.18, 113.3],
      [7.89, 112.92],
    ],
  },
];

const HEIGHT = 600;
const LON0 = 102.0;
const LON1 = 115.4;
const LAT0 = 7.5;
const LAT1 = 23.6;
const KX = Math.cos((15.5 * Math.PI) / 180);
const SCALE = HEIGHT / (LAT1 - LAT0);
const WIDTH = Math.round((LON1 - LON0) * KX * SCALE);
const TOLERANCE = 0.55; // px - độ lệch tối đa khi làm gọn
const MIN_AREA = 1.2; // px² - bỏ đảo/khe hở nhỏ hơn mức này

const Q = 1e6;
const keyOf = (p) => `${Math.round(p[0] * Q)},${Math.round(p[1] * Q)}`;
const project = (p) => ({ x: (p[0] - LON0) * KX * SCALE, y: (LAT1 - p[1]) * SCALE, k: keyOf(p) });

function signedArea(ring, ax = 0, ay = 1) {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i][ax] * ring[i + 1][ay] - ring[i + 1][ax] * ring[i][ay];
  return s / 2;
}
const areaXY = (ring) => {
  let s = 0;
  for (let i = 0; i < ring.length - 1; i++) s += ring[i].x * ring[i + 1].y - ring[i + 1].x * ring[i].y;
  return s / 2;
};

/* ---------- 1. Đọc & gộp ---------- */

const source = JSON.parse(readFileSync(input, "utf8"));
const isoToSlug = new Map();
for (const [slug, codes] of Object.entries(GROUPS)) for (const c of codes) isoToSlug.set(`VN-${c}`, slug);

const vn = source.features.filter((f) => f.properties.adm0_a3 === "VNM");
const seen = new Set();
const edgesBySlug = new Map();
let cancelled = 0;

for (const f of vn) {
  const iso = f.properties.iso_3166_2;
  const slug = isoToSlug.get(iso);
  if (!slug) throw new Error(`Chưa gán nhóm cho ${iso} (${f.properties.name})`);
  seen.add(iso);
  if (!edgesBySlug.has(slug)) edgesBySlug.set(slug, new Map());
  const edges = edgesBySlug.get(slug);
  const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
  for (const poly of polys) {
    poly.forEach((raw, idx) => {
      // Vòng ngoài ngược chiều kim đồng hồ, lỗ thủng cùng chiều → cạnh chung của hai tỉnh kề nhau luôn ngược hướng
      let ring = raw;
      if (signedArea(ring) > 0 !== (idx === 0)) ring = ring.slice().reverse();
      for (let i = 0; i < ring.length - 1; i++) {
        const ka = keyOf(ring[i]);
        const kb = keyOf(ring[i + 1]);
        if (ka === kb) continue;
        if (edges.delete(`${kb}|${ka}`)) cancelled++;
        else edges.set(`${ka}|${kb}`, { a: ring[i], b: ring[i + 1], ka, kb });
      }
    });
  }
}
for (const iso of isoToSlug.keys()) if (!seen.has(iso)) throw new Error(`Dữ liệu nguồn thiếu ${iso}`);

/** Nối các cạnh còn lại thành vòng khép kín. */
function stitch(edges) {
  const byStart = new Map();
  for (const e of edges.values()) {
    if (!byStart.has(e.ka)) byStart.set(e.ka, []);
    byStart.get(e.ka).push(e);
  }
  const used = new Set();
  const rings = [];
  let open = 0;
  for (const first of edges.values()) {
    if (used.has(first)) continue;
    const ring = [first.a];
    let e = first;
    for (;;) {
      used.add(e);
      ring.push(e.b);
      if (e.kb === first.ka) break;
      const next = (byStart.get(e.kb) ?? []).find((c) => !used.has(c));
      if (!next) {
        open++;
        break;
      }
      e = next;
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return { rings, open };
}

/* ---------- 2. Chiếu & lọc vòng quá nhỏ ---------- */

const provinces = [];
let openTotal = 0;
for (const slug of Object.keys(GROUPS)) {
  const { rings, open } = stitch(edgesBySlug.get(slug));
  openTotal += open;
  const projected = rings
    .map((r) => r.map(project))
    .filter((r) => Math.abs(areaXY(r)) >= MIN_AREA)
    .sort((a, b) => Math.abs(areaXY(b)) - Math.abs(areaXY(a)));
  if (!projected.length) throw new Error(`Không có hình cho ${slug}`);
  provinces.push({ slug, rings: projected });
}

/* ---------- 3. Làm gọn theo đoạn biên chung ---------- */

const neighbours = new Map();
const link = (a, b) => {
  if (!neighbours.has(a)) neighbours.set(a, new Set());
  neighbours.get(a).add(b);
};
for (const p of provinces)
  for (const r of p.rings)
    for (let i = 0; i < r.length - 1; i++) {
      link(r[i].k, r[i + 1].k);
      link(r[i + 1].k, r[i].k);
    }
const isJunction = (k) => neighbours.get(k).size > 2;

function distToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  let t = len2 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/** Douglas-Peucker, giữ nguyên hai đầu mút. */
function douglasPeucker(pts, tolerance) {
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [s, e] = stack.pop();
    let max = 0;
    let at = -1;
    for (let i = s + 1; i < e; i++) {
      const d = distToSegment(pts[i], pts[s], pts[e]);
      if (d > max) {
        max = d;
        at = i;
      }
    }
    if (at !== -1 && max > tolerance) {
      keep[at] = 1;
      stack.push([s, at], [at, e]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const arcCache = new Map();
/** Mỗi đoạn biên chỉ làm gọn một lần theo hướng chuẩn → hai tỉnh hai bên nhận đúng cùng một đường. */
function simplifyArc(pts) {
  if (pts.length <= 2) return pts;
  const first = pts[0].k;
  const last = pts[pts.length - 1].k;
  const reverse = first > last || (first === last && pts[1].k > pts[pts.length - 2].k);
  const canon = reverse ? pts.slice().reverse() : pts;
  const cacheKey = `${canon[0].k}|${canon[1].k}|${canon.length}`;
  let out = arcCache.get(cacheKey);
  if (!out) {
    out = douglasPeucker(canon, TOLERANCE);
    arcCache.set(cacheKey, out);
  }
  return reverse ? out.slice().reverse() : out;
}

function simplifyRing(ring) {
  const open = ring.slice(0, -1);
  const cuts = [];
  open.forEach((p, i) => {
    if (isJunction(p.k)) cuts.push(i);
  });
  if (!cuts.length) {
    // Đảo / vòng không chạm tỉnh khác: chia đôi tại điểm xa nhất để giữ hình
    let far = 1;
    let max = 0;
    open.forEach((p, i) => {
      const d = Math.hypot(p.x - open[0].x, p.y - open[0].y);
      if (d > max) {
        max = d;
        far = i;
      }
    });
    const a = douglasPeucker(open.slice(0, far + 1), TOLERANCE);
    const b = douglasPeucker([...open.slice(far), open[0]], TOLERANCE);
    return [...a, ...b.slice(1)];
  }
  const rotated = [...open.slice(cuts[0]), ...open.slice(0, cuts[0])];
  const idx = cuts.map((c) => c - cuts[0]);
  idx.push(rotated.length);
  rotated.push(rotated[0]);
  const out = [];
  for (let i = 0; i < idx.length - 1; i++) {
    const arc = simplifyArc(rotated.slice(idx[i], idx[i + 1] + 1));
    out.push(...(i === 0 ? arc : arc.slice(1)));
  }
  return out;
}

/* ---------- 4. Điểm đặt nhãn (điểm nằm sâu nhất trong hình) ---------- */

function inside(p, rings) {
  let c = false;
  for (const r of rings)
    for (let i = 0; i < r.length - 1; i++) {
      const a = r[i];
      const b = r[i + 1];
      if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
  return c;
}
function clearance(p, rings) {
  let min = Infinity;
  for (const r of rings) for (let i = 0; i < r.length - 1; i++) min = Math.min(min, distToSegment(p, r[i], r[i + 1]));
  return min;
}
function labelPoint(rings) {
  const outer = rings[0];
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of outer) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  let best = null;
  let span = { x0, x1, y0, y1 };
  for (let pass = 0; pass < 3; pass++) {
    const n = 26;
    const w = span.x1 - span.x0;
    const h = span.y1 - span.y0;
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        const p = { x: span.x0 + ((i + 0.5) / n) * w, y: span.y0 + ((j + 0.5) / n) * h };
        if (!inside(p, rings)) continue;
        const d = clearance(p, rings);
        if (!best || d > best.d) best = { ...p, d };
      }
    if (!best) break;
    span = { x0: best.x - w / n, x1: best.x + w / n, y0: best.y - h / n, y1: best.y + h / n };
  }
  return best ?? { x: (x0 + x1) / 2, y: (y0 + y1) / 2, d: 0 };
}

/* ---------- 5. Xuất ---------- */

const tenths = (v) => Math.round(v * 10);
const num = (t) => {
  const s = (t / 10).toString();
  return s.startsWith("0.") ? s.slice(1) : s.startsWith("-0.") ? `-${s.slice(2)}` : s;
};

function toPath(ring) {
  const pts = [];
  for (const p of ring) {
    const q = [tenths(p.x), tenths(p.y)];
    const prev = pts[pts.length - 1];
    if (!prev || prev[0] !== q[0] || prev[1] !== q[1]) pts.push(q);
  }
  if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
  if (pts.length < 3) return "";
  let d = `M${num(pts[0][0])},${num(pts[0][1])}l`;
  const steps = [];
  for (let i = 1; i < pts.length; i++)
    steps.push(`${num(pts[i][0] - pts[i - 1][0])},${num(pts[i][1] - pts[i - 1][1])}`);
  d += `${steps.join(" ")}z`;
  return d;
}

let pointsBefore = 0;
let pointsAfter = 0;
const shapes = provinces.map((p) => {
  const rings = p.rings.map((r) => {
    pointsBefore += r.length;
    const s = simplifyRing(r);
    s.push(s[0]);
    pointsAfter += s.length;
    return s;
  });
  const kept = rings.filter((r) => Math.abs(areaXY(r)) >= MIN_AREA * 0.6);
  const lp = labelPoint(kept);
  const d = kept.map(toPath).join("");
  return { slug: p.slug, d, cx: Math.round(lp.x * 10) / 10, cy: Math.round(lp.y * 10) / 10, rings: kept.length };
});

const islands = ISLANDS.map((g) => {
  const dots = g.points.map(([lat, lon]) => {
    const p = project([lon, lat]);
    return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
  });
  const xs = dots.map((d) => d[0]);
  const ys = dots.map((d) => d[1]);
  return {
    key: g.key,
    name: g.name,
    province: g.province,
    dots,
    cx: Math.round(((Math.min(...xs) + Math.max(...xs)) / 2) * 10) / 10,
    top: Math.min(...ys),
    bottom: Math.max(...ys),
  };
});

const banner = `/**
 * TỰ SINH - không sửa tay. Tạo lại bằng: node scripts/build-vn-map.mjs <file geojson Natural Earth>
 * Hình 34 tỉnh/thành sau sắp xếp 01/07/2025, gộp từ ranh giới 63 tỉnh của Natural Earth (public domain).
 * Hình đã làm gọn để hiển thị tổng quan - không dùng làm ranh giới hành chính chính xác.
 */`;
const ts = `${banner}
export const VN_MAP_SIZE = { width: ${WIDTH}, height: ${HEIGHT} } as const;

export type VnMapShape = {
  /** slug tỉnh/thành - khớp bảng Province */
  slug: string;
  /** path SVG trong hệ toạ độ VN_MAP_SIZE */
  d: string;
  /** điểm nằm sâu trong hình - dùng đặt nhãn */
  cx: number;
  cy: number;
};

export const VN_MAP_SHAPES: VnMapShape[] = [
${shapes.map((s) => `  { slug: ${JSON.stringify(s.slug)}, cx: ${s.cx}, cy: ${s.cy}, d: ${JSON.stringify(s.d)} },`).join("\n")}
];

export type VnMapIslandGroup = {
  key: string;
  name: string;
  /** slug tỉnh/thành quản lý */
  province: string;
  /** vị trí đánh dấu các đảo chính */
  dots: Array<[number, number]>;
  cx: number;
  top: number;
  bottom: number;
};

export const VN_MAP_ISLANDS: VnMapIslandGroup[] = ${JSON.stringify(islands)};
`;
writeFileSync(outTs, ts);

if (outSvg) {
  const palette = ["#b7e4c7", "#74c69d", "#52b788", "#40916c", "#2d6a4f"];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH * 2}" height="${HEIGHT * 2}">
<rect width="100%" height="100%" fill="#eef4fb"/>
${shapes.map((s, i) => `<path d="${s.d}" fill="${palette[i % 5]}" stroke="#fff" stroke-width=".7" stroke-linejoin="round"/>`).join("\n")}
${shapes.map((s) => `<circle cx="${s.cx}" cy="${s.cy}" r="1.6" fill="#d00"/><text x="${s.cx + 3}" y="${s.cy + 2}" font-size="6" font-family="sans-serif">${s.slug}</text>`).join("\n")}
${islands.map((g) => g.dots.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.4" fill="#2d6a4f"/>`).join("") + `<text x="${g.cx}" y="${g.top - 6}" font-size="7" text-anchor="middle" font-family="sans-serif">${g.name}</text>`).join("\n")}
</svg>`;
  writeFileSync(outSvg, svg);
}

console.log(
  JSON.stringify(
    {
      provinces: shapes.length,
      size: `${WIDTH}x${HEIGHT}`,
      cancelledEdges: cancelled,
      openRings: openTotal,
      pointsBefore,
      pointsAfter,
      bytes: ts.length,
      ringsPerProvince: Object.fromEntries(shapes.map((s) => [s.slug, s.rings])),
    },
    null,
    1,
  ),
);
