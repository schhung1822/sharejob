import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PARTNERS } from "@/lib/handbook";
import { PARTNER_PAGES, PARTNER_ROLES } from "@/lib/partner-pages";
import {
  PARTNER_REPORT_PATH,
  maskStats,
  monthStartVn,
  partnerConsentText,
  partnerSlugFromSource,
  partnerSlugSchema,
  partnerUtmSource,
  reportPeriod,
  withPartnerSource,
} from "@/lib/partners";
import { isExcludedPath } from "@/server/tracking/events";

/** Độ sáng tương đối theo WCAG. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

describe("nội dung trang đối tác khai cứng trong mã", () => {
  it("đủ cho mọi đối tác ở trang Giới thiệu; nhãn vai trò nằm trong sơ đồ; logo có thật", () => {
    expect(Object.keys(PARTNER_PAGES).sort()).toEqual(PARTNERS.map((p) => p.slug).sort());
    const tags: string[] = PARTNER_ROLES.map((r) => r.tag);
    for (const p of PARTNERS) {
      expect(partnerSlugSchema.safeParse(p.slug).success, p.slug).toBe(true);
      expect(tags, p.slug).toContain(p.tag);
      expect(fs.existsSync(path.join(process.cwd(), "public", p.logo)), p.logo).toBe(true);
    }
  });

  it("bộ màu của từng trang đủ tương phản ở cả giao diện sáng và tối", () => {
    const contrast = (x: string, y: string) => {
      const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    const hex = /^#[0-9a-f]{6}$/;
    const fills = new Set<string>();
    for (const [slug, { theme }] of Object.entries(PARTNER_PAGES)) {
      const colors = [...theme.fill, ...theme.ink, ...theme.text.flat(), ...theme.canvas, ...theme.soft];
      for (const c of colors) expect(c, slug).toMatch(hex);
      for (const g of theme.glow) expect(g, slug).toMatch(/^\d{1,3} \d{1,3} \d{1,3}$/);
      // Chữ trắng (cỡ thường) trên dải màu của nút và thẻ nổi bật
      for (const f of theme.fill) expect(contrast("#ffffff", f), `${slug} ${f}`).toBeGreaterThanOrEqual(4.5);
      for (const mode of [0, 1] as const) {
        const canvas = theme.canvas[mode];
        // Nhãn và liên kết (chữ nhỏ) trên nền khung trang
        expect(contrast(theme.ink[mode], canvas), `${slug} ink ${mode}`).toBeGreaterThanOrEqual(4.5);
        // Tiêu đề là chữ lớn: tối thiểu 3:1
        for (const t of [...theme.text[mode], theme.soft[mode]])
          expect(contrast(t, canvas), `${slug} ${t} ${mode}`).toBeGreaterThanOrEqual(3);
      }
      // Nền sáng phải sáng, nền tối phải tối (chữ thường của giao diện đặt thẳng lên đó)
      expect(luminance(theme.canvas[0]), slug).toBeGreaterThan(0.8);
      expect(luminance(theme.canvas[1]), slug).toBeLessThan(0.02);
      fills.add(theme.fill.join());
    }
    // Mỗi đối tác một bộ màu riêng
    expect(fills.size).toBe(Object.keys(PARTNER_PAGES).length);
  });

  it("tiêu đề mở bằng phần in nhạt, cụm nhấn nằm ở phần còn lại và không kết thúc bằng dấu chấm", () => {
    for (const [slug, page] of Object.entries(PARTNER_PAGES)) {
      expect(page.headline.startsWith(page.soft), slug).toBe(true);
      expect(page.headline.slice(page.soft.length), slug).toContain(page.mark);
      expect(page.headline.endsWith("."), slug).toBe(false);
    }
  });

  it("liên kết ra ngoài đều là https", () => {
    const urls = Object.values(PARTNER_PAGES).flatMap((p) =>
      p.about ? [...p.about.links.map((l) => l.url), ...p.about.areas.flatMap((a) => (a.url ? [a.url] : []))] : [],
    );
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.filter((u) => !u.startsWith("https://"))).toEqual([]);
  });
});

describe("nguồn đối tác", () => {
  it("gắn utm_source dành riêng, giữ tham số sẵn có", () => {
    expect(partnerUtmSource("soict")).toBe("dt-soict");
    expect(withPartnerSource("/viec-lam", "soict")).toBe("/viec-lam?utm_source=dt-soict&utm_medium=partner");
    expect(withPartnerSource("/viec-lam?nganh=it", "soict")).toBe(
      "/viec-lam?nganh=it&utm_source=dt-soict&utm_medium=partner",
    );
  });

  it("trang báo cáo mang mã riêng trên địa chỉ: không đo lường, không ghi làm nguồn truy cập", () => {
    expect(isExcludedPath(`${PARTNER_REPORT_PATH}/abcdefghijklmnopqrstuvwx`)).toBe(true);
    expect(isExcludedPath("/doi-tac/soict")).toBe(false);
  });
});

describe("làm mờ số trong báo cáo cho đối tác", () => {
  it("từ ngưỡng trở lên chỉ còn bội số của ngưỡng, dưới ngưỡng không nói, lượt xem giữ nguyên", () => {
    expect(maskStats({ views: 3, accounts: 41, withCv: 22, applied: 9, interviewed: 4, hired: 0 }, 5)).toEqual({
      views: 3,
      accounts: 40,
      withCv: 20,
      applied: 5,
      interviewed: null,
      hired: null,
    });
  });

  it("không chỉ ra được người còn lại, và 0 với 1 trông như nhau", () => {
    const all = maskStats({ views: 0, accounts: 6, withCv: 6, applied: 6, interviewed: 1, hired: 5 }, 5);
    expect([all.accounts, all.hired]).toEqual([5, 5]);
    const none = maskStats({ views: 0, accounts: 0, withCv: 0, applied: 0, interviewed: 0, hired: 0 }, 5);
    const one = maskStats({ views: 0, accounts: 1, withCv: 1, applied: 1, interviewed: 1, hired: 1 }, 5);
    expect(one).toEqual(none);
  });

  it("đến hết tháng trước theo giờ Việt Nam", () => {
    // 17:00 UTC ngày 31/12 đã là 0 giờ ngày 01/01 ở Việt Nam
    expect(monthStartVn(new Date("2026-12-31T16:59:59Z")).toISOString()).toBe("2026-11-30T17:00:00.000Z");
    expect(monthStartVn(new Date("2026-12-31T17:00:00Z")).toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("khoảng thời gian lạ thì dùng 12 tháng", () => {
    expect(reportPeriod("abc").id).toBe("365");
    expect(reportPeriod(undefined).id).toBe("365");
    expect(reportPeriod("all").days).toBeNull();
  });
});

describe("đồng ý được tính cho đối tác", () => {
  it("đối tác suy ra từ nguồn chạm đầu; mã lạ thì không có", () => {
    expect(partnerSlugFromSource({ landingPath: "/doi-tac/soict" })).toBe("soict");
    expect(partnerSlugFromSource({ landingPath: "/viec-lam", utmSource: "dt-noti-vn" })).toBe("noti-vn");
    expect(partnerSlugFromSource({ landingPath: "/doi-tac/soict", utmSource: "dt-iconnex" })).toBe("iconnex");
    expect(partnerSlugFromSource({ utmSource: "facebook", landingPath: "/" })).toBeNull();
    expect(partnerSlugFromSource({ landingPath: "/doi-tac/soict/../x" })).toBeNull();
    expect(partnerSlugFromSource({ utmSource: "dt-<script>" })).toBeNull();
    expect(partnerSlugFromSource({})).toBeNull();
  });

  // Đổi chữ câu đồng ý: người dùng phải đồng ý lại và Chính sách bảo mật phải khớp
  it("câu đồng ý không đổi ngoài ý muốn", () => {
    expect(createHash("sha256").update(partnerConsentText("Đối tác thử")).digest("hex")).toBe(
      "f339cc07ff2d33ad40f19657e317bcd87bca19ba86c050b778665499e92625b1",
    );
  });
});

/** Cam kết trong Chính sách bảo mật: đối tác chỉ có con số; dữ liệu đối tác không đụng AI, hồ sơ hay gửi tin. */
describe("phần đối tác chỉ đếm, không đọc dữ liệu cá nhân", () => {
  const ROOT = path.resolve(__dirname, "../../src");
  const filesIn = (dir: string): string[] =>
    fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
      const rel = `${dir}/${e.name}`;
      return e.isDirectory() ? filesIn(rel) : /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
    });
  const areas = [
    "server/partners",
    "components/partners",
    "app/(public)/doi-tac",
    "app/(public)/bao-cao-doi-tac",
    "app/admin/doi-tac",
  ];
  const files = areas.flatMap(filesIn);
  const source = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");

  // server/mcp/url chỉ là hàm lấy tên miền của trang
  it("không nạp AI, hồ sơ, giải mã hồ sơ, gửi tin hay MCP", () => {
    expect(files.length).toBeGreaterThan(8);
    const hits = files.filter((f) =>
      /@\/server\/(ai|profile|cv|messaging|mcp(?!\/url)|jobapply|candidates)\b/.test(source(f)),
    );
    expect(hits).toEqual([]);
  });

  it("truy vấn người dùng chỉ để đếm, không lấy dòng nào ra", () => {
    const hits = files.filter((f) =>
      /db\.(user|jobApplication|candidateProfile|cvDocument)\.(find|aggregate|groupBy)/.test(source(f)),
    );
    expect(hits).toEqual([]);
  });
});
