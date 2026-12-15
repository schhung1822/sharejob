import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: vi.fn() }));
vi.mock("@/server/messaging/transactional", () => ({ sendTransactional: vi.fn() }));

import { employerNoticeMessage } from "@/server/employer/notify";

const BASE = "https://sharejob.example";

describe("employerNoticeMessage - email báo kết quả xác minh doanh nghiệp", () => {
  it("đã xác minh: mẫu employer_verified, link đi qua đăng nhập rồi về đúng hồ sơ", () => {
    const m = employerNoticeMessage(BASE, { kind: "verified", id: "abcdefghij12", company: "Công ty Ví Dụ" });
    expect(m.key).toBe("employer_verified");
    expect(m.vars.company).toBe("Công ty Ví Dụ");
    expect(m.vars.link.startsWith(`${BASE}/`)).toBe(true);
    expect(decodeURIComponent(m.vars.link)).toContain("/app/doanh-nghiep/xac-minh/abcdefghij12");
    expect(m.vars).not.toHaveProperty("note");
  });

  it.each([
    ["needs_info", "employer_needs_info"],
    ["rejected", "employer_rejected"],
  ] as const)("%s: mẫu %s kèm lời nhắn gọn một dòng", (kind, key) => {
    const m = employerNoticeMessage(BASE, {
      kind,
      id: "abcdefghij12",
      company: "Ví\nDụ",
      note: "Dòng một\n\n  dòng hai",
    });
    expect(m.key).toBe(key);
    expect(m.vars.note).toBe("Dòng một dòng hai");
    expect(m.vars.company).toBe("Ví Dụ");
  });

  it("biến chỉ gồm tên công ty, link và lời nhắn - không mã số thuế, tên pháp lý hay người liên hệ", () => {
    const m = employerNoticeMessage(BASE, {
      kind: "needs_info",
      id: "abcdefghij12",
      company: "A",
      note: "Bổ sung website.",
    });
    expect(Object.keys(m.vars).sort()).toEqual(["company", "link", "note"]);
  });
});
