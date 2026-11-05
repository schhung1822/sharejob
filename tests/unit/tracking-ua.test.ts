import { describe, expect, it } from "vitest";
import { isBot, parseUa } from "@/server/tracking/ua";
import { parseConsent, serializeConsent } from "@/server/tracking/events";

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const WIN_CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const COCCOC =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) coc_coc_browser/130.0.0 Chrome/124.0.0.0 Safari/537.36";
const ANDROID_ZALO =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 Zalo android/12";
const IPAD =
  "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

describe("parseUa", () => {
  it("nhận diện thiết bị, trình duyệt, HĐH", () => {
    expect(parseUa(IPHONE)).toEqual({ device: "mobile", browser: "Safari", os: "iOS" });
    expect(parseUa(WIN_CHROME)).toEqual({ device: "desktop", browser: "Chrome", os: "Windows" });
    expect(parseUa(COCCOC).browser).toBe("Cốc Cốc");
    expect(parseUa(ANDROID_ZALO)).toMatchObject({ device: "mobile", browser: "Zalo (trong ứng dụng)", os: "Android" });
    expect(parseUa(IPAD).device).toBe("tablet");
  });
});

describe("isBot", () => {
  it("lọc bot và UA rỗng", () => {
    expect(isBot("Googlebot/2.1 (+http://www.google.com/bot.html)")).toBe(true);
    expect(isBot("facebookexternalhit/1.1")).toBe(true);
    expect(isBot("Mozilla/5.0 HeadlessChrome/120.0")).toBe(true);
    expect(isBot("")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot(WIN_CHROME)).toBe(false);
  });
});

describe("consent cookie", () => {
  it("đọc/ghi", () => {
    expect(parseConsent("necessary|analytics|marketing")).toEqual({ analytics: true, marketing: true });
    expect(parseConsent(encodeURIComponent("necessary|analytics"))).toEqual({ analytics: true, marketing: false });
    expect(parseConsent("necessary")).toEqual({ analytics: false, marketing: false });
    expect(parseConsent(undefined)).toEqual({ analytics: false, marketing: false });
    expect(serializeConsent({ analytics: false, marketing: true })).toBe("necessary|marketing");
  });
});
