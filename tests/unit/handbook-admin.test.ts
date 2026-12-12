import { describe, expect, it } from "vitest";
import {
  HANDBOOK_COVER_ICONS,
  HANDBOOK_TONE_COUNT,
  coverImageError,
  handbookArticleInputSchema,
  handbookCategoryInputSchema,
  hasSections,
  isHandbookCoverIcon,
  normalizeCoverTone,
  normalizeSlugInput,
  normalizeTags,
  parseTagsText,
  publishBlockers,
  renumber,
  reorderIds,
  slugError,
  slugFromTitle,
  uniqueSlug,
} from "@/lib/handbook-admin";
import { toHandbookArticle, type HandbookRow } from "@/server/handbook/map";

describe("cẩm nang Admin - đường dẫn bài", () => {
  it("tạo đường dẫn không dấu từ tiêu đề và cắt theo độ dài tối đa", () => {
    expect(slugFromTitle("Đàm phán lương: nói gì, khi nào?")).toBe("dam-phan-luong-noi-gi-khi-nao");
    expect(slugFromTitle("a".repeat(200))).toHaveLength(80);
    expect(slugFromTitle("!!!")).toBe("");
  });

  it("chuẩn hoá khi gõ vào ô đường dẫn: bỏ dấu, chữ thường, ký tự lạ thành gạch ngang, giữ gạch cuối để gõ tiếp", () => {
    expect(normalizeSlugInput("Viết CV  Khớp JD")).toBe("viet-cv-khop-jd");
    expect(normalizeSlugInput("-bai/moi_")).toBe("bai-moi-");
    expect(normalizeSlugInput("abc-")).toBe("abc-");
  });

  it("chỉ nhận chữ thường không dấu, số và gạch ngang, 3-80 ký tự", () => {
    expect(slugError("viet-cv-khop-jd")).toBeNull();
    expect(slugError("")).toMatch(/Nhập/);
    expect(slugError("ab")).toMatch(/ít nhất/);
    expect(slugError("a".repeat(81))).toMatch(/tối đa/);
    for (const bad of ["Viet-CV", "viet--cv", "-viet-cv", "viet-cv-", "viết-cv", "viet cv", "viet/cv", "viet_cv"])
      expect(slugError(bad), bad).toMatch(/chữ thường/);
  });

  it("thêm số vào sau khi đường dẫn đã bị chiếm", () => {
    expect(uniqueSlug("tim-viec", new Set())).toBe("tim-viec");
    expect(uniqueSlug("tim-viec", new Set(["tim-viec"]))).toBe("tim-viec-2");
    expect(uniqueSlug("tim-viec", new Set(["tim-viec", "tim-viec-2", "tim-viec-3"]))).toBe("tim-viec-4");
  });
});

describe("cẩm nang Admin - ảnh bìa", () => {
  it("để trống là hợp lệ; ảnh phải nằm trong /handbook/ và đúng đuôi", () => {
    expect(coverImageError("")).toBeNull();
    expect(coverImageError("   ")).toBeNull();
    for (const ok of ["/handbook/ban-viet.webp", "/handbook/a.JPG", "/handbook/a.jpeg", "/handbook/x/y.png"])
      expect(coverImageError(ok), ok).toBeNull();
  });

  it("từ chối địa chỉ web, thoát thư mục, đuôi lạ và ký tự nguy hiểm", () => {
    for (const bad of [
      "https://evil.test/a.png",
      "//evil.test/handbook/a.png",
      "/handbook/../secret.png",
      "/handbook/..%2Fa.png",
      "/handbook\\a.png",
      "/handbook/a.svg",
      "/handbook/a.webp?x=1",
      "/handbook/a b.webp",
      "/handbook/",
      "/handbook/.webp",
      "/brand/logo.png",
      "handbook/a.png",
    ])
      expect(coverImageError(bad), bad).not.toBeNull();
  });

  it("biểu tượng và tông màu lạ được đưa về giá trị an toàn", () => {
    expect(HANDBOOK_COVER_ICONS).toEqual(["cv", "ats", "interview", "question", "salary", "map", "graduate"]);
    expect(isHandbookCoverIcon("salary")).toBe(true);
    expect(isHandbookCoverIcon("lucide")).toBe(false);
    expect(normalizeCoverTone(3)).toBe(3);
    for (const bad of [-1, HANDBOOK_TONE_COUNT, 1.5, "2", null, Number.NaN]) expect(normalizeCoverTone(bad)).toBe(0);
  });
});

describe("cẩm nang Admin - thẻ", () => {
  it("bỏ trống và bỏ trùng không phân biệt hoa thường hay dấu, giữ cách viết đầu tiên", () => {
    expect(normalizeTags([" CV ", "cv", "", "Ứng   tuyển", "ung tuyen", "JD"])).toEqual(["CV", "Ứng tuyển", "JD"]);
    expect(parseTagsText("CV, JD ;ứng tuyển\nCV,,")).toEqual(["CV", "JD", "ứng tuyển"]);
  });
});

describe("cẩm nang Admin - điều kiện đăng bài", () => {
  it("bài chưa đủ tóm tắt hoặc nội dung thì chưa đăng được", () => {
    expect(publishBlockers({ excerpt: "ngắn", body: "ngắn" })).toHaveLength(2);
    expect(publishBlockers({ excerpt: "x".repeat(20), body: "y".repeat(99) })).toHaveLength(1);
    expect(publishBlockers({ excerpt: " ".repeat(30), body: "y".repeat(100) })).toHaveLength(1);
    expect(publishBlockers({ excerpt: "x".repeat(20), body: "y".repeat(100) })).toEqual([]);
  });

  it('nhận biết bài có mục "## "', () => {
    expect(hasSections("Mở bài\n\n## Mục một\n\nNội dung")).toBe(true);
    expect(hasSections("##không-có-khoảng-trắng\n### Mục con")).toBe(false);
    expect(hasSections("Chỉ có đoạn văn")).toBe(false);
  });
});

const VALID = {
  title: "Viết CV khớp mô tả công việc",
  slug: "viet-cv-khop-mo-ta",
  excerpt: "Cách đọc JD và sắp xếp lại kinh nghiệm thật cho khớp.",
  categoryId: "cat_1",
  tags: ["CV", " cv ", "JD"],
  body: "## Mục một\n\n" + "Nội dung bài viết. ".repeat(10),
  coverIcon: "cv",
  coverTone: 2,
  coverImage: "",
  aiAssisted: true,
  status: "PUBLISHED" as const,
};

describe("cẩm nang Admin - lược đồ kiểm tra bài viết", () => {
  it("nhận bài hợp lệ, chuẩn hoá thẻ và ảnh bìa trống thành null", () => {
    const data = handbookArticleInputSchema.parse(VALID);
    expect(data.tags).toEqual(["CV", "JD"]);
    expect(data.coverImage).toBeNull();
    expect(data.sortOrder).toBeUndefined();
    expect(
      handbookArticleInputSchema.parse({ ...VALID, coverImage: " /handbook/a.webp ", sortOrder: 0 }),
    ).toMatchObject({
      coverImage: "/handbook/a.webp",
      sortOrder: 0,
    });
  });

  it("bản nháp được lưu dở dang, nhưng đăng bài thì bắt buộc đủ tóm tắt và nội dung", () => {
    const draft = { ...VALID, status: "DRAFT" as const, excerpt: "", body: "" };
    expect(handbookArticleInputSchema.safeParse(draft).success).toBe(true);
    const published = handbookArticleInputSchema.safeParse({ ...draft, status: "PUBLISHED" });
    expect(published.success).toBe(false);
    if (!published.success) {
      const paths = published.error.issues.map((i) => i.path.join("."));
      expect(paths).toContain("excerpt");
      expect(paths).toContain("body");
    }
  });

  it("báo lỗi đúng trường cho đường dẫn, ảnh bìa, thẻ, thứ tự và biểu tượng", () => {
    const fieldsOf = (patch: object) => {
      const r = handbookArticleInputSchema.safeParse({ ...VALID, ...patch });
      return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
    };
    expect(fieldsOf({ slug: "Viet CV" })).toContain("slug");
    expect(fieldsOf({ coverImage: "https://x.test/a.png" })).toContain("coverImage");
    expect(fieldsOf({ tags: Array.from({ length: 9 }, (_, i) => `thẻ ${i}`) })).toContain("tags");
    expect(fieldsOf({ tags: ["x".repeat(31)] })).toContain("tags");
    expect(fieldsOf({ sortOrder: -1 })).toContain("sortOrder");
    expect(fieldsOf({ sortOrder: 1.5 })).toContain("sortOrder");
    expect(fieldsOf({ coverIcon: "lucide" })).toContain("coverIcon");
    expect(fieldsOf({ coverTone: HANDBOOK_TONE_COUNT })).toContain("coverTone");
    expect(fieldsOf({ title: "Ngắn" })).toContain("title");
    expect(fieldsOf({ categoryId: "" })).toContain("categoryId");
    expect(fieldsOf({ status: "ARCHIVED" })).toContain("status");
  });

  it("tên chủ đề cần 2-60 ký tự", () => {
    expect(handbookCategoryInputSchema.parse({ name: "  Kỹ năng mềm " }).name).toBe("Kỹ năng mềm");
    expect(handbookCategoryInputSchema.safeParse({ name: "A" }).success).toBe(false);
    expect(handbookCategoryInputSchema.safeParse({ name: "a".repeat(61) }).success).toBe(false);
  });
});

describe("cẩm nang Admin - sắp xếp lại thứ tự", () => {
  const ids = ["a", "b", "c", "d"];

  it("đưa bài tới trước hoặc sau bài đích, không sửa danh sách gốc", () => {
    expect(reorderIds(ids, "c", "a", "before")).toEqual(["c", "a", "b", "d"]);
    expect(reorderIds(ids, "a", "b", "after")).toEqual(["b", "a", "c", "d"]);
    expect(reorderIds(ids, "a", "d", "after")).toEqual(["b", "c", "d", "a"]);
    expect(reorderIds(ids, "d", "a", "before")).toEqual(["d", "a", "b", "c"]);
    expect(ids).toEqual(["a", "b", "c", "d"]);
  });

  it("đích không liền kề (khi đang lọc) vẫn chèn đúng chỗ; id lạ hoặc trùng đích thì không làm gì", () => {
    expect(reorderIds(ids, "d", "b", "before")).toEqual(["a", "d", "b", "c"]);
    expect(reorderIds(ids, "x", "a", "before")).toBeNull();
    expect(reorderIds(ids, "a", "x", "after")).toBeNull();
    expect(reorderIds(ids, "a", "a", "after")).toBeNull();
  });

  it("đánh lại số 0..n-1 và chỉ trả những dòng có số thay đổi", () => {
    const current = [
      { id: "a", sortOrder: 0 },
      { id: "b", sortOrder: 1 },
      { id: "c", sortOrder: 2 },
      { id: "d", sortOrder: 3 },
    ];
    expect(renumber(current, ["a", "c", "b", "d"])).toEqual([
      { id: "c", sortOrder: 1 },
      { id: "b", sortOrder: 2 },
    ]);
    expect(renumber(current, ids)).toEqual([]);
  });

  it("gộp số thứ tự trùng hoặc có khoảng trống về 0..n-1 theo thứ tự đang hiển thị", () => {
    const messy = [
      { id: "a", sortOrder: 5 },
      { id: "b", sortOrder: 5 },
      { id: "c", sortOrder: 40 },
    ];
    expect(renumber(messy, ["a", "b", "c"])).toEqual([
      { id: "a", sortOrder: 0 },
      { id: "b", sortOrder: 1 },
      { id: "c", sortOrder: 2 },
    ]);
  });
});

describe("cẩm nang - dòng cơ sở dữ liệu thành bài hiển thị", () => {
  const row: HandbookRow = {
    slug: "dam-phan-luong",
    title: "Đàm phán lương",
    excerpt: "Tóm tắt",
    tags: ["Lương"],
    body: "## Mục\n\nNội dung",
    coverIcon: "salary",
    coverTone: 4,
    coverImage: null,
    aiAssisted: true,
    publishedAt: new Date("2026-12-02T00:00:00+07:00"),
    createdAt: new Date("2026-11-01T00:00:00Z"),
    category: { slug: "luong-dai-ngo", name: "Lương và đãi ngộ" },
  };

  it("ngày đăng là yyyy-MM-dd theo giờ Việt Nam, kể cả khi UTC vẫn là ngày hôm trước", () => {
    expect(toHandbookArticle(row).publishedAt).toBe("2026-12-02");
    expect(toHandbookArticle({ ...row, publishedAt: new Date("2026-12-01T16:59:59Z") }).publishedAt).toBe("2026-12-01");
    expect(toHandbookArticle({ ...row, publishedAt: new Date("2026-12-01T17:00:00Z") }).publishedAt).toBe("2026-12-02");
    expect(toHandbookArticle({ ...row, publishedAt: new Date("2026-12-31T20:00:00Z") }).publishedAt).toBe("2027-01-01");
  });

  it("chưa có ngày đăng thì lấy ngày tạo", () => {
    expect(toHandbookArticle({ ...row, publishedAt: null }).publishedAt).toBe("2026-11-01");
  });

  it("giữ nguyên nội dung, chủ đề, thẻ và cờ AI; ảnh bìa chỉ có khi đã đặt", () => {
    const article = toHandbookArticle(row);
    expect(article).toMatchObject({
      slug: "dam-phan-luong",
      title: "Đàm phán lương",
      tags: ["Lương"],
      body: "## Mục\n\nNội dung",
      aiAssisted: true,
      category: { slug: "luong-dai-ngo", name: "Lương và đãi ngộ" },
      cover: { icon: "salary", tone: 4 },
    });
    expect(article.cover).not.toHaveProperty("image");
    expect(toHandbookArticle({ ...row, coverImage: "/handbook/ban-viet.webp" }).cover.image).toBe(
      "/handbook/ban-viet.webp",
    );
    expect(toHandbookArticle({ ...row, coverImage: "  " }).cover).not.toHaveProperty("image");
  });

  it("biểu tượng và tông màu lạ trong DB không làm hỏng ảnh bìa", () => {
    expect(toHandbookArticle({ ...row, coverIcon: "khong-co", coverTone: 99 }).cover).toEqual({ icon: "cv", tone: 0 });
  });
});
