import { describe, expect, it } from "vitest";
import { httpsUrl, socialLinks, supportContacts } from "@/lib/support-links";

describe("liên hệ hỗ trợ và mạng xã hội", () => {
  it("chỉ nhận địa chỉ https, giá trị khác coi như chưa điền", () => {
    expect(httpsUrl(" https://facebook.com/sharejob ")).toBe("https://facebook.com/sharejob");
    for (const bad of ["", "facebook.com/x", "http://x.vn", "javascript:alert(1)", "https://a b"])
      expect(httpsUrl(bad)).toBe("");
  });

  it("đủ sáu kênh theo thứ tự, kênh chưa điền không có đường dẫn", () => {
    const links = socialLinks({ youtubeUrl: "https://youtube.com/@sharejob" });
    expect(links.map((l) => l.id)).toEqual(["facebook", "youtube", "tiktok", "threads", "zalo", "linkedin"]);
    expect(links.filter((l) => l.href).map((l) => l.id)).toEqual(["youtube"]);
  });

  it("Zalo và hotline hỗ trợ có đường lui, giá trị giữ chỗ không được hiện", () => {
    expect(supportContacts({}, { phone: "[Số điện thoại]" })).toEqual({ zaloHref: "", hotline: "", hotlineHref: "" });
    expect(supportContacts({ zaloUrl: "https://zalo.me/1" }, { phone: "024 1234 5678" })).toEqual({
      zaloHref: "https://zalo.me/1",
      hotline: "024 1234 5678",
      hotlineHref: "tel:02412345678",
    });
    expect(
      supportContacts({ supportZaloUrl: "https://zalo.me/2", zaloUrl: "https://zalo.me/1", hotline: "1900 1234" }, {}),
    ).toMatchObject({ zaloHref: "https://zalo.me/2", hotlineHref: "tel:19001234" });
  });
});
