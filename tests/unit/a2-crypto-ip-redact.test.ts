import { afterEach, describe, expect, it, vi } from "vitest";
import { decrypt, encrypt, normalizePhone, phoneHash } from "@/lib/crypto";
import { clientIp } from "@/lib/client-ip";
import { redact } from "@/lib/redact";
import { renderEmail, renderString } from "@/server/messaging/render";
import { verifyZaloSignature } from "@/server/messaging/zns";
import { parseConsent } from "@/server/tracking/events";
import { stripUrlForAds } from "@/server/tracking/channel";
import { candidateFilterSchema } from "@/server/candidates/filter";
import { createHash } from "node:crypto";

describe("crypto - AES-GCM", () => {
  it("từ chối auth tag bị cắt ngắn (GCM tag ngắn dễ bị giả mạo)", () => {
    const c = encrypt("Nguyễn Văn A");
    const [v, iv, tag, enc] = c.split(":");
    const short = Buffer.from(tag, "base64").subarray(0, 4).toString("base64");
    expect(() => decrypt(`${v}:${iv}:${short}:${enc}`)).toThrow();
    expect(decrypt(c)).toBe("Nguyễn Văn A");
  });

  it("từ chối phiên bản khoá / IV sai định dạng", () => {
    const [, iv, tag, enc] = encrypt("x").split(":");
    expect(() => decrypt(`vabc:${iv}:${tag}:${enc}`)).toThrow();
    expect(() => decrypt(`v1:${Buffer.alloc(8).toString("base64")}:${tag}:${enc}`)).toThrow();
  });
});

describe("normalizePhone - mọi cách viết số VN cho cùng một hash", () => {
  it("0 / +84 / 84 / 0084 / '+84 0...' đều về 0xxxxxxxxx", () => {
    for (const p of ["0912 345 678", "+84 912 345 678", "84912345678", "0084912345678", "+84 0912 345 678"]) {
      expect(normalizePhone(p)).toBe("0912345678");
    }
    expect(phoneHash("0084 912 345 678")).toBe(phoneHash("0912345678"));
  });
});

describe("clientIp - không tin phần tử X-Forwarded-For do client tự gửi", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lấy phần tử cuối (do reverse proxy thêm)", () => {
    const h = new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    expect(clientIp(h)).toBe("203.0.113.9");
  });

  it("bỏ giá trị không phải IP, dùng x-real-ip dự phòng", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "<script>", "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
    expect(clientIp(new Headers({ "x-forwarded-for": "a".repeat(200) }))).toBeNull();
  });

  it("CF-Connecting-IP chỉ khi TRUST_CF_HEADERS=true", () => {
    const h = new Headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" });
    expect(clientIp(h)).toBe("9.9.9.9");
    vi.stubEnv("TRUST_CF_HEADERS", "true");
    expect(clientIp(h)).toBe("1.1.1.1");
  });
});

describe("redact - SĐT có ngoặc", () => {
  it("che (+84) 912..., (84) 912... và số bàn (024) ...", () => {
    for (const p of ["(+84) 912 345 678", "(84) 912.345.678", "(024) 3825 1234", "(028)-3822-1234"]) {
      const r = redact(`Liên hệ tuyển dụng ${p} giờ hành chính`);
      expect(r.text).toContain("[số điện thoại]");
      expect(r.text).not.toMatch(/\d{4}/);
    }
  });
});

describe("render email - chống chèn HTML từ biến", () => {
  it("{{{bien}}} và {{&bien}} trong mẫu vẫn escape giá trị người dùng", () => {
    const evil = `<a href="https://lua-dao.example">Bấm</a>`;
    for (const tpl of ["Chào {{{name}}}", "Chào {{&name}}", "Chào {{name}}"]) {
      const out = renderString(tpl, { name: evil }, { html: true });
      expect(out).not.toContain("<a");
      expect(out).toContain("&lt;a");
    }
  });

  it("tiêu đề (text) không escape và không có xuống dòng", () => {
    const r = renderEmail({
      subject: "Chào {{name}}\r\nBcc: x@y.z",
      bodyHtml: "<p>{{{name}}}</p>",
      purpose: "TRANSACTIONAL",
      vars: { name: "A & B" },
      ctx: {
        site: { name: "AI-CV", url: "https://x.vn" },
        company: { name: "C", address: "D", email: "e@x.vn" },
        marketingPrefix: "",
      },
    });
    expect(r.subject).toBe("Chào A & B Bcc: x@y.z");
    expect(r.html).toContain("<p>A &amp; B</p>");
  });
});

describe("chữ ký webhook Zalo", () => {
  const input = { appId: "123", rawBody: '{"a":1}', timestamp: "1700000000000", secret: "s3cret" };
  const mac = createHash("sha256").update(`123{"a":1}1700000000000s3cret`).digest("hex");

  it("đúng chữ ký thì nhận, sai/thiếu/độ dài khác thì từ chối", () => {
    expect(verifyZaloSignature({ ...input, header: `mac=${mac}` })).toBe(true);
    expect(verifyZaloSignature({ ...input, header: `mac=${mac.toUpperCase()}` })).toBe(true);
    expect(verifyZaloSignature({ ...input, header: `mac=${"0".repeat(64)}` })).toBe(false);
    expect(verifyZaloSignature({ ...input, header: "mac=abc" })).toBe(false);
    expect(verifyZaloSignature({ ...input, header: null })).toBe(false);
  });
});

describe("tracking", () => {
  it("cookie đồng ý hỏng không làm lỗi bộ thu", () => {
    expect(parseConsent("%E0%A4%A")).toEqual({ analytics: false, marketing: false });
    expect(parseConsent("necessary%7Canalytics")).toEqual({ analytics: true, marketing: false });
  });

  it("URL gửi Meta/TikTok bỏ query/hash (token, dữ liệu cá nhân)", () => {
    expect(stripUrlForAds("https://ai-cv.vn/huy-dang-ky?t=abc.def#x")).toBe("https://ai-cv.vn/huy-dang-ky");
    expect(stripUrlForAds("https://ai-cv.vn/mcp?key=sk_123")).toBe("https://ai-cv.vn/mcp");
    expect(stripUrlForAds("javascript:alert(1)")).toBeNull();
    expect(stripUrlForAds("không phải url")).toBeNull();
  });
});

describe("bộ lọc ứng viên - ngày", () => {
  it("bỏ ngày sai định dạng, cắt phần giờ", () => {
    const f = candidateFilterSchema.parse({ createdFrom: "abc", createdTo: "2026-11-09T10:00:00.000Z" });
    expect(f.createdFrom).toBeUndefined();
    expect(f.createdTo).toBe("2026-11-09");
  });

  it("giới hạn số id trong bộ lọc", () => {
    expect(() => candidateFilterSchema.parse({ tagIds: Array.from({ length: 201 }, (_, i) => `t${i}`) })).toThrow();
  });
});
