import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleBody } from "@/components/article/article-body";
import { docToMarkdown, markdownToDoc, markdownToText } from "@/lib/article-doc";
import { coverImageError } from "@/lib/handbook-admin";
import {
  articleImageMaxWidth,
  articleImageThumb,
  handbookImageIds,
  handbookImageSrc,
  parseArticleImage,
} from "@/lib/handbook-image";

const findArticle = vi.fn();
const findImage = vi.fn();
const getViewer = vi.fn();
vi.mock("@/lib/db", () => ({
  db: { handbookArticle: { findFirst: findArticle }, handbookImage: { findUnique: findImage } },
}));
vi.mock("@/server/auth/session", () => ({ getViewer }));

const { GET } = await import("@/app/api/cam-nang/anh/[id]/route");
const { normalizeImage, thumbnail } = await import("@/server/image");

const ID = "cmy2izav700bi6sjgqsib0mfb";
const SRC = handbookImageSrc({ id: ID, width: 1200, height: 800 });

describe("ảnh cẩm nang: địa chỉ", () => {
  it("chỉ nhận ảnh tải lên và ảnh có sẵn", () => {
    expect(SRC).toBe(`/api/cam-nang/anh/${ID}?s=1200x800`);
    expect(parseArticleImage(SRC)).toEqual({ id: ID, width: 1200, height: 800 });
    expect(parseArticleImage("/handbook/ban-viet.webp")).toEqual({ id: null, width: null, height: null });
    for (const bad of [
      "https://evil.test/a.png",
      `https://evil.test${SRC}`,
      "//evil.test/a.png",
      "/handbook/../a.png",
      "/handbook/a.svg",
      `${SRC}&x=1`,
      "/api/cam-nang/anh/../../privacy/export",
      "data:image/png;base64,AAAA",
      "javascript:alert(1)",
      null,
    ])
      expect(parseArticleImage(bad), String(bad)).toBeNull();
  });

  it("dùng được làm ảnh bìa, tìm được mã ảnh, tính bề ngang hiển thị", () => {
    expect(coverImageError(SRC)).toBeNull();
    expect(coverImageError(`https://evil.test${SRC}`)).not.toBeNull();
    expect(articleImageThumb(SRC)).toBe(`/api/cam-nang/anh/${ID}?nho=1`);
    expect(articleImageThumb("/handbook/a.webp")).toBe("/handbook/a.webp");
    expect(handbookImageIds(`![a](${SRC}) chữ ![b](${SRC})`)).toEqual([ID]);
    expect(articleImageMaxWidth({ id: ID, width: 300, height: 200 })).toBe(300);
    expect(articleImageMaxWidth({ id: ID, width: 900, height: 1800 })).toBe(320);
  });
});

describe("ảnh cẩm nang: trong bài", () => {
  const md = `Mở bài.\n\n![Bàn làm việc](${SRC} "Ảnh: \\"minh hoạ\\"")\n\nKết.`;

  it("thành khối ảnh trong trình soạn rồi ghi lại như cũ", () => {
    const doc = markdownToDoc(md);
    expect(doc.content?.[1]).toEqual({
      type: "image",
      attrs: { src: SRC, alt: "Bàn làm việc", caption: 'Ảnh: "minh hoạ"' },
    });
    expect(markdownToDoc(docToMarkdown(doc))).toEqual(doc);
    expect(markdownToText(md)).not.toContain("api");
  });

  it("ảnh từ trang khác giữ nguyên văn, ảnh đang tải lên chưa ghi vào bài", () => {
    const external = "![x](https://evil.test/a.png)";
    expect(markdownToDoc(external).content?.[0]?.type).toBe("rawMarkdown");
    expect(docToMarkdown(markdownToDoc(external))).toBe(external);
    const uploading = { type: "image", attrs: { src: null, preview: "blob:x", uploadId: "u1" } };
    expect(docToMarkdown({ type: "doc", content: [uploading] })).toBe("");
  });

  it("trang công khai dựng thành hình có chú thích, không nằm trong thẻ p", () => {
    const html = renderToStaticMarkup(createElement(ArticleBody, { id: "x", body: md, toc: [] }));
    expect(html).toContain("<figure><img");
    expect(html).not.toContain("<p><figure>");
    expect(html).toContain('alt="Bàn làm việc"');
    expect(html).toContain('width="1200" height="800"');
    expect(html).toContain("<figcaption>Ảnh: &quot;minh hoạ&quot;</figcaption>");
  });
});

describe("ảnh cẩm nang: quyền xem", () => {
  const call = (query = "") =>
    GET({ url: `http://x/api/cam-nang/anh/${ID}${query}` } as never, { params: Promise.resolve({ id: ID }) });
  beforeEach(() => {
    vi.clearAllMocks();
    findImage.mockResolvedValue({ data: new Uint8Array([1, 2, 3]), thumb: new Uint8Array([9]) });
    findArticle.mockResolvedValue(null);
    getViewer.mockResolvedValue(null);
  });

  it("công khai khi bài đã đăng dùng ảnh", async () => {
    findArticle.mockResolvedValue({ id: "a" });
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("public");
    expect(findArticle.mock.calls[0]![0].where.status).toBe("PUBLISHED");
    expect(getViewer).not.toHaveBeenCalled();
  });

  it("ảnh của bản nháp: khách và vai trò không có quyền nội dung nhận 404, không đọc dữ liệu ảnh", async () => {
    expect((await call()).status).toBe(404);
    getViewer.mockResolvedValue({ id: "u", admin: null });
    expect((await call()).status).toBe(404);
    getViewer.mockResolvedValue({ id: "u", admin: { role: "FINANCE" } });
    expect((await call()).status).toBe(404);
    expect(findImage).not.toHaveBeenCalled();
    getViewer.mockResolvedValue({ id: "u", admin: { role: "CONTENT" } });
    const res = await call("?nho=1");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("private");
  });
});

describe("chuẩn hoá ảnh", () => {
  const spec = { name: "Ảnh", width: 800, height: 800, min: 200, maxBytes: 400_000, maxUpload: 5e6, tooBig: "to" };
  it("xoá metadata, thu nhỏ, đổi sang WebP; từ chối tệp không phải ảnh", async () => {
    const input = await sharp({ create: { width: 1600, height: 1000, channels: 3, background: "#0a7" } })
      .withExif({ IFD0: { Make: "MayAnhRieng" } })
      .jpeg()
      .toBuffer();
    expect((await sharp(input).metadata()).exif).toBeTruthy();
    const out = await normalizeImage(new Uint8Array(input), spec);
    expect([out.width, out.height]).toEqual([800, 500]);
    const meta = await sharp(out.data).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect((await sharp(await thumbnail(out.data, 320)).metadata()).width).toBe(320);
    await expect(normalizeImage(new TextEncoder().encode("<svg onload=alert(1)>"), spec)).rejects.toThrow("PNG, JPG");
  });
});
