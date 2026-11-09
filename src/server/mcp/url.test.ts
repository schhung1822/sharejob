import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: vi.fn() }));
vi.mock("@/server/settings", () => ({ getSetting: vi.fn() }));

import { normalizeBaseUrl, pickBaseUrl } from "./url";

describe("pickBaseUrl - không tin Host/X-Forwarded-Host của client", () => {
  it("APP_URL được ưu tiên", () => {
    expect(
      pickBaseUrl({ env: "https://cv.example.vn/", siteUrl: "https://other.vn", requestBase: "https://evil.test" }),
    ).toBe("https://cv.example.vn");
  });
  it("không có APP_URL: dùng site.url, bỏ qua host của request (host-header injection)", () => {
    expect(pickBaseUrl({ siteUrl: "https://cv.example.vn", requestBase: "https://evil.test" })).toBe(
      "https://cv.example.vn",
    );
    expect(pickBaseUrl({ siteUrl: "http://localhost:3000", requestBase: "https://evil.test" })).toBe(
      "http://localhost:3000",
    );
  });
  it("host request trùng site.url → dùng site.url", () => {
    expect(pickBaseUrl({ siteUrl: "https://cv.example.vn", requestBase: "https://CV.example.vn" })).toBe(
      "https://cv.example.vn",
    );
  });
  it("allowRequestHost (chỉ hiển thị cho admin): dùng host request khi site.url trống / localhost", () => {
    expect(
      pickBaseUrl({ siteUrl: "http://localhost:3000", requestBase: "https://cv.example.vn", allowRequestHost: true }),
    ).toBe("https://cv.example.vn");
    expect(pickBaseUrl({ siteUrl: "", requestBase: "https://cv.example.vn", allowRequestHost: true })).toBe(
      "https://cv.example.vn",
    );
    expect(
      pickBaseUrl({ siteUrl: "https://cv.example.vn", requestBase: "https://evil.test", allowRequestHost: true }),
    ).toBe("https://cv.example.vn");
  });
  it("normalizeBaseUrl chỉ nhận http(s), bỏ / cuối", () => {
    expect(normalizeBaseUrl("https://a.vn/app/")).toBe("https://a.vn/app");
    expect(normalizeBaseUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeBaseUrl("https://u:p@a.vn")).toBeNull();
    expect(normalizeBaseUrl("")).toBeNull();
  });
});
