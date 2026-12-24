import { describe, expect, it } from "vitest";
import { opensInNewTab, siteAreaOf } from "@/lib/site-area";

const to = (url: string) => {
  const u = new URL(url, "https://sharejob.example");
  return { pathname: u.pathname, search: u.search };
};

describe("siteAreaOf", () => {
  it("phân ba khu theo tiền tố đường dẫn", () => {
    expect(siteAreaOf("/")).toBe("public");
    expect(siteAreaOf("/viec-lam/ke-toan-abc")).toBe("public");
    expect(siteAreaOf("/app")).toBe("app");
    expect(siteAreaOf("/app/tin-tuyen-dung/moi")).toBe("app");
    expect(siteAreaOf("/admin")).toBe("admin");
    expect(siteAreaOf("/admin/nguoi-dung")).toBe("admin");
  });
  it("không nhầm đường dẫn chỉ giống tiền tố", () => {
    expect(siteAreaOf("/application")).toBe("public");
    expect(siteAreaOf("/administrator")).toBe("public");
  });
  it("các trang vào khu thành viên (chọn vai trò, đồng ý lại, hoàn tất đăng ký) thuộc khu thành viên", () => {
    for (const p of ["/chon-vai-tro", "/dong-y-lai", "/dang-ky/hoan-tat", "/bat-dau"])
      expect(siteAreaOf(p)).toBe("app");
    expect(siteAreaOf("/dang-nhap")).toBe("public");
    expect(siteAreaOf("/dang-nhap/quan-tri")).toBe("public");
  });
  it("link cần đăng nhập (/tiep-tuc) tính theo trang đích", () => {
    expect(siteAreaOf("/tiep-tuc", "?den=%2Fapp%2Ftao-cv%3Fviec%3Dke-toan")).toBe("app");
    expect(siteAreaOf("/tiep-tuc", "?den=%2Fviec-lam%2Fke-toan-abc")).toBe("public");
    // đích không nằm trong danh sách cho phép thì coi như công khai
    expect(siteAreaOf("/tiep-tuc", "?den=%2Fadmin")).toBe("public");
    expect(siteAreaOf("/tiep-tuc")).toBe("public");
  });
});

describe("opensInNewTab", () => {
  it("công khai ↔ khu thành viên ↔ quản trị: mở tab mới", () => {
    expect(opensInNewTab("/", to("/app"))).toBe(true);
    expect(opensInNewTab("/viec-lam", to("/tiep-tuc?den=%2Fapp%2Ftao-cv"))).toBe(true);
    expect(opensInNewTab("/app/cv", to("/"))).toBe(true);
    expect(opensInNewTab("/app/cv", to("/admin"))).toBe(true);
    expect(opensInNewTab("/admin/nguoi-dung", to("/app"))).toBe(true);
    expect(opensInNewTab("/admin", to("/viec-lam"))).toBe(true);
  });
  it("trong cùng một khu: ở lại tab", () => {
    expect(opensInNewTab("/", to("/viec-lam"))).toBe(false);
    expect(opensInNewTab("/app/cv", to("/app/tao-cv"))).toBe(false);
    expect(opensInNewTab("/admin/nguoi-dung", to("/admin/mau-cv"))).toBe(false);
    expect(opensInNewTab("/viec-lam/ke-toan", to("/tiep-tuc?den=%2Fviec-lam%2Fke-toan"))).toBe(false);
    expect(opensInNewTab("/chon-vai-tro", to("/app"))).toBe(false);
  });
  it("đường dẫn API và MCP (tải tệp) không tính là chuyển khu", () => {
    expect(opensInNewTab("/app/ung-tuyen", to("/api/ung-tuyen/abc/pdf"))).toBe(false);
    expect(opensInNewTab("/", to("/mcp"))).toBe(false);
  });
});
