import { describe, expect, it } from "vitest";
import { trialLink } from "@/lib/trial-link";

describe("nút Đăng ký dùng thử tuyển hộ", () => {
  it("có link https thì mở link đó ở tab mới", () => {
    expect(trialLink(" https://zalo.me/abc ", "a@b.vn")).toEqual({ href: "https://zalo.me/abc", external: true });
  });

  it("link không phải https bị bỏ qua, quay về email", () => {
    for (const url of ["http://zalo.me/abc", "javascript:alert(1)", "zalo.me/abc"]) {
      expect(trialLink(url, "a@b.vn")?.external).toBe(false);
    }
  });

  it("không có link thì mở email với nội dung điền sẵn (tên, SĐT/Zalo, vị trí cần tuyển)", () => {
    const link = trialLink("", "support@sharejob.vn");
    expect(link?.href.startsWith("mailto:support@sharejob.vn?subject=")).toBe(true);
    const body = decodeURIComponent(link!.href.split("body=")[1]!);
    expect(body).toContain("Họ tên:");
    expect(body).toContain("Số điện thoại / Zalo:");
    expect(body).toContain("Vị trí cần tuyển:");
  });

  it("chưa có cả link lẫn email thật thì không hiện nút", () => {
    expect(trialLink("", "[Email]")).toBeNull();
  });
});
