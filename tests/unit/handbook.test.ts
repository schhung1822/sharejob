import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PARTNERS,
  extractToc,
  footerPartners,
  handbookHref,
  headingId,
  partnerAlt,
  partnerHost,
  partnerLinkLabel,
  pickRelated,
  readingMinutes,
  toHandbookSummary,
} from "@/lib/handbook";
import { HANDBOOK_ARTICLES, HANDBOOK_CATEGORIES } from "@/server/handbook/articles";

describe("cẩm nang - mục lục và thời gian đọc", () => {
  it("lấy mục lục từ tiêu đề cấp 2, bỏ qua cấp khác và chữ thường", () => {
    const body = "Mở bài\n\n## Đọc JD thế nào\n\nnội dung\n\n### Mục con\n\n## Sửa CV ra sao  \n\n#Không phải tiêu đề";
    expect(extractToc(body)).toEqual([
      { id: "doc-jd-the-nao", title: "Đọc JD thế nào" },
      { id: "sua-cv-ra-sao", title: "Sửa CV ra sao" },
    ]);
    expect(extractToc("không có mục nào")).toEqual([]);
  });

  it("tên mục bỏ ký hiệu markdown, bỏ qua dòng trong khối mã", () => {
    const body = "## **Đọc** JD \\[mới\\] và [xem](/viec-lam) `CV`\n\n```\n## không phải mục\n```\n\n## 2 * 3 là gì";
    expect(extractToc(body).map((t) => t.title)).toEqual(["Đọc JD [mới] và xem CV", "2 * 3 là gì"]);
  });

  it("tiêu đề trùng nhau được đánh số để neo không đụng nhau", () => {
    expect(extractToc("## Lưu ý\n\n## Lưu ý\n\n## Lưu ý").map((t) => t.id)).toEqual(["luu-y", "luu-y-2", "luu-y-3"]);
    expect(headingId("!!!")).toBe("muc");
  });

  it("thời gian đọc tối thiểu 1 phút và tăng theo độ dài", () => {
    expect(readingMinutes("")).toBe(1);
    expect(readingMinutes("một hai ba")).toBe(1);
    expect(readingMinutes(Array.from({ length: 700 }, () => "chữ").join(" "))).toBe(4);
  });
});

describe("cẩm nang - bộ bài khởi đầu", () => {
  it("slug không trùng, đủ trường và thuộc chủ đề đã khai báo", () => {
    const slugs = HANDBOOK_ARTICLES.map((a) => a.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    const categories = new Set<string>(Object.values(HANDBOOK_CATEGORIES).map((c) => c.slug));
    for (const a of HANDBOOK_ARTICLES) {
      expect(a.slug).toMatch(/^[a-z0-9-]{5,80}$/);
      expect(a.title.length).toBeGreaterThan(10);
      expect(a.excerpt.length).toBeGreaterThan(40);
      expect(categories.has(a.category.slug)).toBe(true);
      expect(a.publishedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(a.tags.length).toBeGreaterThan(0);
      expect(handbookHref(a)).toBe(`/cam-nang/${a.slug}`);
    }
  });

  it("mỗi bài có mục lục từ 3 mục, không dùng gạch dài, bài soạn bằng AI có gắn cờ để ghi nhãn", () => {
    for (const a of HANDBOOK_ARTICLES) {
      const toc = extractToc(a.body);
      expect(toc.length, a.slug).toBeGreaterThanOrEqual(3);
      expect(new Set(toc.map((t) => t.id)).size).toBe(toc.length);
      expect(`${a.title}${a.excerpt}${a.body}`.includes("—"), a.slug).toBe(false);
      expect(a.aiAssisted).toBe(true);
    }
  });

  it("bản rút gọn không mang nội dung bài; bài liên quan ưu tiên cùng chủ đề và không kèm bài đang đọc", () => {
    const all = HANDBOOK_ARTICLES.map(toHandbookSummary);
    expect(all[0]).not.toHaveProperty("body");
    expect(all[0]!.readingMinutes).toBeGreaterThanOrEqual(1);
    const current = all.find((a) => a.category.slug === "phong-van")!;
    const related = pickRelated(all, current, 3);
    expect(related).toHaveLength(3);
    expect(related.some((a) => a.slug === current.slug)).toBe(false);
    expect(related[0]!.category.slug).toBe("phong-van");
  });
});

describe("trang giới thiệu - đối tác", () => {
  it("mỗi đối tác có tên và file logo có thật", () => {
    expect(PARTNERS.length).toBeGreaterThanOrEqual(5);
    expect(new Set(PARTNERS.map((p) => p.slug)).size).toBe(PARTNERS.length);
    for (const p of PARTNERS) {
      expect(p.name.length).toBeGreaterThan(2);
      expect(existsSync(`public${p.logo}`), p.logo).toBe(true);
    }
  });

  it("thứ tự đối tác: trang Giới thiệu có iConneX, noti.vn, Nextgency đứng đầu; chân trang iConneX, Nextgency, noti.vn, SOICT, DX", () => {
    expect(PARTNERS.slice(0, 3).map((p) => p.slug)).toEqual(["iconnex", "noti-vn", "nextgency"]);
    expect(footerPartners().map((p) => p.slug)).toEqual(["iconnex", "nextgency", "noti-vn", "soict", "dx-academy"]);
    expect(footerPartners()).toHaveLength(PARTNERS.length);
  });

  it("Kidemy không còn trong danh sách đối tác", () => {
    expect(PARTNERS.some((p) => /kidemy/i.test(p.slug + p.name))).toBe(false);
  });

  it("website đối tác là https, tên miền hiển thị bỏ www, chữ thay thế có tên đối tác", () => {
    for (const p of PARTNERS) {
      if (p.url) expect(p.url, p.slug).toMatch(/^https:\/\/[^\s/]+\.[a-z]{2,}/);
      expect(partnerAlt(p)).toContain(p.name);
      expect(partnerLinkLabel(p)).toContain(p.name);
    }
    expect(partnerHost({ url: "https://www.nextgency.vn" })).toBe("nextgency.vn");
    expect(partnerHost({ url: undefined })).toBeNull();
  });

  it("đối tác có vai trò thì vai trò không trống", () => {
    for (const p of PARTNERS) if (p.role !== undefined) expect(p.role.trim().length, p.slug).toBeGreaterThan(10);
  });
});
