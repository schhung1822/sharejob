import { describe, expect, it } from "vitest";
import {
  EMPTY_FILTER,
  PAGE_SIZE,
  clampPage,
  countByCategory,
  filterTemplates,
  isTemplateIdShape,
  libraryQuery,
  matchesQuery,
  pageCount,
  pageList,
  pageSlice,
  parseCategoryParam,
  parseLevelParam,
  parsePageParam,
  previewUrl,
  templateHref,
  type LibraryTemplate,
} from "@/lib/cv-template-library";
import { CANDIDATE_NAV, EMPLOYER_NAV, COLLABORATOR_NAV } from "@/config/nav";
import { roleForPath } from "@/lib/account-role";

const base: Omit<LibraryTemplate, "id" | "name"> = {
  description: null,
  category: "vietnam",
  level: null,
  region: "VN",
  standardNote: "",
  atsFriendly: true,
  hasPhoto: false,
  preview: "/x",
};
const t = (id: string, name: string, over: Partial<LibraryTemplate> = {}): LibraryTemplate => ({
  ...base,
  id,
  name,
  ...over,
});

const ITEMS: LibraryTemplate[] = [
  t("tpl_aaaaaaaa01", "Thanh lịch", { hasPhoto: true, description: "Có ảnh chân dung, hợp hồ sơ văn phòng" }),
  t("tpl_aaaaaaaa02", "Harvard Classic", {
    category: "international",
    region: "US",
    standardNote: "Chuẩn học thuật Mỹ",
  }),
  t("tpl_aaaaaaaa03", "Kế toán - Kiểm toán", { category: "industry", atsFriendly: false }),
  t("tpl_aaaaaaaa04", "Junior Starter", { category: "level", level: "junior" }),
  t("tpl_aaaaaaaa05", "Quản lý cấp cao", { category: "level", level: "manager", hasPhoto: true }),
];
const ids = (list: LibraryTemplate[]) => list.map((x) => x.id);

describe("thư viện mẫu CV - tìm kiếm", () => {
  it("không phân biệt dấu và hoa thường", () => {
    expect(matchesQuery(ITEMS[2], "ke toan")).toBe(true);
    expect(matchesQuery(ITEMS[2], "KẾ TOÁN")).toBe(true);
    expect(matchesQuery(ITEMS[2], "đào tạo")).toBe(false);
  });
  it("mỗi từ phải khớp (không cần liền nhau)", () => {
    expect(matchesQuery(ITEMS[2], "kiem toan ke")).toBe(true);
    expect(matchesQuery(ITEMS[2], "ke xe")).toBe(false);
  });
  it("tìm được theo mô tả, ghi chú chuẩn, nhóm và cấp bậc", () => {
    expect(matchesQuery(ITEMS[0], "chan dung")).toBe(true);
    expect(matchesQuery(ITEMS[1], "hoc thuat")).toBe(true);
    expect(matchesQuery(ITEMS[1], "quoc te")).toBe(true);
    expect(matchesQuery(ITEMS[3], "junior")).toBe(true);
    expect(matchesQuery(ITEMS[4], "theo cap bac manager")).toBe(true);
  });
  it("ô trống hoặc chỉ khoảng trắng thì khớp mọi mẫu", () => {
    expect(matchesQuery(ITEMS[0], "")).toBe(true);
    expect(matchesQuery(ITEMS[0], "   ")).toBe(true);
  });
});

describe("thư viện mẫu CV - bộ lọc", () => {
  it("không lọc gì thì giữ nguyên thứ tự do quản trị viên sắp", () => {
    expect(ids(filterTemplates(ITEMS, EMPTY_FILTER))).toEqual(ids(ITEMS));
  });
  it("lọc theo nhóm", () => {
    expect(ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, category: "international" }))).toEqual(["tpl_aaaaaaaa02"]);
    expect(ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, category: "level" }))).toEqual([
      "tpl_aaaaaaaa04",
      "tpl_aaaaaaaa05",
    ]);
  });
  it("cấp bậc chỉ có tác dụng trong nhóm Theo cấp bậc", () => {
    expect(ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, category: "level", level: "manager" }))).toEqual([
      "tpl_aaaaaaaa05",
    ]);
    // Cấp bậc còn sót khi đã đổi sang nhóm khác không được làm mất mẫu
    expect(ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, category: "industry", level: "manager" }))).toEqual([
      "tpl_aaaaaaaa03",
    ]);
  });
  it("lọc có ảnh và chuẩn ATS, kết hợp được với nhóm và ô tìm", () => {
    expect(ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, photoOnly: true }))).toEqual([
      "tpl_aaaaaaaa01",
      "tpl_aaaaaaaa05",
    ]);
    expect(ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, atsOnly: true }))).not.toContain("tpl_aaaaaaaa03");
    expect(
      ids(filterTemplates(ITEMS, { ...EMPTY_FILTER, category: "level", photoOnly: true, query: "quan ly" })),
    ).toEqual(["tpl_aaaaaaaa05"]);
  });
  it("đếm theo nhóm tính trên các bộ lọc còn lại, không tính chính bộ lọc nhóm", () => {
    const c = countByCategory(ITEMS, { ...EMPTY_FILTER, category: "industry" });
    expect(c).toEqual({ all: 5, vietnam: 1, international: 1, industry: 1, level: 2 });
    const photo = countByCategory(ITEMS, { ...EMPTY_FILTER, photoOnly: true });
    expect(photo).toEqual({ all: 2, vietnam: 1, international: 0, industry: 0, level: 1 });
  });
});

describe("thư viện mẫu CV - tham số và link", () => {
  it("bỏ qua nhóm và cấp bậc lạ trên URL", () => {
    expect(parseCategoryParam("level")).toBe("level");
    expect(parseCategoryParam("../../etc")).toBeNull();
    expect(parseCategoryParam(["level"])).toBeNull();
    expect(parseCategoryParam(undefined)).toBeNull();
    expect(parseLevelParam("manager")).toBe("manager");
    expect(parseLevelParam("ceo")).toBeNull();
  });
  it("mã mẫu phải đúng hình thức trước khi tra cơ sở dữ liệu", () => {
    expect(isTemplateIdShape("cm0abcdefghij12345")).toBe(true);
    expect(isTemplateIdShape("ngan")).toBe(false);
    expect(isTemplateIdShape("a/../b".padEnd(12, "x"))).toBe(false);
    expect(isTemplateIdShape(["cm0abcdefghij12345"])).toBe(false);
    expect(isTemplateIdShape(undefined)).toBe(false);
  });
  it("link dùng mẫu đi tới trang gửi JD; ảnh xem trước chọn ngôn ngữ theo nhóm", () => {
    expect(templateHref("cm0abcdefghij12345")).toBe("/app/tao-cv?mau=cm0abcdefghij12345");
    expect(previewUrl("cm0abcdefghij12345", 7, "international")).toBe(
      "/api/mau-cv/cm0abcdefghij12345/xem-truoc?v=7&lang=en",
    );
    expect(previewUrl("cm0abcdefghij12345", 7, "vietnam")).toContain("lang=vi");
  });
});

describe("thư viện mẫu CV - phân trang", () => {
  const many = Array.from({ length: 45 }, (_, i) => t(`tpl_bbbbbbbb${String(i).padStart(2, "0")}`, `Mẫu ${i + 1}`));

  it("mỗi trang 20 mẫu", () => {
    expect(PAGE_SIZE).toBe(20);
    expect(pageCount(0)).toBe(1);
    expect(pageCount(20)).toBe(1);
    expect(pageCount(21)).toBe(2);
    expect(pageCount(45)).toBe(3);
  });

  it("cắt đúng mẫu của từng trang, giữ thứ tự", () => {
    expect(pageSlice(many, 1).map((x) => x.name)).toEqual(many.slice(0, 20).map((x) => x.name));
    expect(pageSlice(many, 2)[0]!.name).toBe("Mẫu 21");
    expect(pageSlice(many, 3)).toHaveLength(5);
    expect(pageSlice([], 1)).toEqual([]);
  });

  it("số trang ngoài khoảng được đưa về trang gần nhất", () => {
    expect(clampPage(0, 45)).toBe(1);
    expect(clampPage(-3, 45)).toBe(1);
    expect(clampPage(9, 45)).toBe(3);
    expect(clampPage(2.9, 45)).toBe(2);
    expect(clampPage(Number.NaN, 45)).toBe(1);
    // Lọc xong chỉ còn 5 mẫu trong khi đang ở trang 3 → hiện trang 1, không hiện trang trống
    expect(pageSlice(many.slice(0, 5), 3)).toHaveLength(5);
  });

  it("tham số ?trang= lạ thì về trang 1", () => {
    expect(parsePageParam("2")).toBe(2);
    expect(parsePageParam(undefined)).toBe(1);
    expect(parsePageParam(["2", "3"])).toBe(1);
    for (const bad of ["0", "-1", "1.5", "abc", "2abc", " 2", "99999", "1e3", ""]) expect(parsePageParam(bad)).toBe(1);
  });

  it("dãy nút số trang có trang đầu, trang cuối, trang kề và chỗ nhảy cóc", () => {
    expect(pageList(1, 1)).toEqual([1]);
    expect(pageList(1, 4)).toEqual([1, 2, "gap", 4]);
    expect(pageList(3, 4)).toEqual([1, 2, 3, 4]);
    expect(pageList(5, 10)).toEqual([1, "gap", 4, 5, 6, "gap", 10]);
    expect(pageList(10, 10)).toEqual([1, "gap", 9, 10]);
  });

  it("URL chỉ ghi nhóm, cấp bậc (khi đang ở nhóm cấp bậc) và trang từ 2 trở đi", () => {
    expect(libraryQuery(null, null, 1)).toBe("");
    expect(libraryQuery(null, null, 3)).toBe("trang=3");
    expect(libraryQuery("industry", "junior", 1)).toBe("nhom=industry");
    expect(libraryQuery("level", "junior", 2)).toBe("nhom=level&cap=junior&trang=2");
  });
});

describe("thư viện mẫu CV - menu và khu vực", () => {
  const hrefs = (groups: typeof CANDIDATE_NAV) => groups.flatMap((g) => g.items.map((i) => i.href));
  it("chỉ có trong menu ứng viên", () => {
    expect(hrefs(CANDIDATE_NAV)).toContain("/app/mau-cv");
    expect(hrefs(EMPLOYER_NAV)).not.toContain("/app/mau-cv");
    expect(hrefs(COLLABORATOR_NAV)).not.toContain("/app/mau-cv");
  });
  it("thuộc khu ứng viên", () => {
    expect(roleForPath("/app/mau-cv")).toBe("CANDIDATE");
    expect(roleForPath("/app/mau-cv?nhom=level")).toBe("CANDIDATE");
  });
});
