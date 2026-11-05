import { describe, expect, it } from "vitest";
import { classifyChannel, hostOf } from "@/server/tracking/channel";

describe("classifyChannel", () => {
  const site = "ai-cv.noti.vn";
  it("không nguồn → Direct", () => {
    expect(classifyChannel({ siteHost: site })).toBe("Direct");
    expect(classifyChannel({ referrerHost: "ai-cv.noti.vn", siteHost: site })).toBe("Direct");
  });
  it("Google tự nhiên và trả phí", () => {
    expect(classifyChannel({ referrerHost: "www.google.com", siteHost: site })).toBe("Organic Search");
    expect(classifyChannel({ referrerHost: "coccoc.com", siteHost: site })).toBe("Organic Search");
    expect(classifyChannel({ utmSource: "google", utmMedium: "cpc" })).toBe("Paid Search");
    expect(classifyChannel({ clickIdType: "gclid" })).toBe("Paid Search");
  });
  it("Mạng xã hội", () => {
    expect(classifyChannel({ referrerHost: "l.facebook.com" })).toBe("Organic Social");
    expect(classifyChannel({ utmSource: "facebook", utmMedium: "paid_social" })).toBe("Paid Social");
    expect(classifyChannel({ utmSource: "tiktok", utmMedium: "cpc" })).toBe("Paid Social");
    expect(classifyChannel({ clickIdType: "fbclid" })).toBe("Paid Social");
    expect(classifyChannel({ clickIdType: "ttclid" })).toBe("Paid Social");
    expect(classifyChannel({ utmSource: "linkedin", utmMedium: "social" })).toBe("Organic Social");
  });
  it("Zalo là kênh riêng", () => {
    expect(classifyChannel({ utmSource: "zalo", utmMedium: "cpc" })).toBe("Zalo");
    expect(classifyChannel({ referrerHost: "zalo.me" })).toBe("Zalo");
  });
  it("Email và giới thiệu", () => {
    expect(classifyChannel({ utmSource: "newsletter", utmMedium: "email" })).toBe("Email");
    expect(classifyChannel({ referrerHost: "vnexpress.net" })).toBe("Referral");
    expect(classifyChannel({ utmSource: "partner-x", utmMedium: "referral" })).toBe("Referral");
  });
  it("trả phí không rõ nền tảng → Other", () => {
    expect(classifyChannel({ utmSource: "abc-network", utmMedium: "display" })).toBe("Other");
  });
  it("hostOf", () => {
    expect(hostOf("https://www.Google.com/search?q=x")).toBe("google.com");
    expect(hostOf("không phải url")).toBeNull();
  });
});
