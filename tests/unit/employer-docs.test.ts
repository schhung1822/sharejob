import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ getPublishedDoc: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/server/legal", () => ({ getPublishedDoc: mocks.getPublishedDoc }));

import { loadEmployerDocs } from "@/server/employer/docs";

const publish = (privacy: string | null, terms: string | null) =>
  mocks.getPublishedDoc.mockImplementation(async (type: string) => {
    const version = type === "PRIVACY" ? privacy : terms;
    return version ? { version } : null;
  });

beforeEach(() => vi.clearAllMocks());

describe("loadEmployerDocs - cổng phiên bản của xác minh doanh nghiệp", () => {
  it("mở khi cả Chính sách bảo mật và Điều khoản đã công bố từ 1.5.0; ghi phiên bản Chính sách", async () => {
    publish("1.5.0", "1.5.0");
    expect(await loadEmployerDocs()).toEqual({ ok: true, privacyVersion: "1.5.0" });
    publish("1.6.2", "1.5.1");
    expect(await loadEmployerDocs()).toEqual({ ok: true, privacyVersion: "1.6.2" });
  });

  it("đóng khi Chính sách bảo mật còn bản cũ", async () => {
    publish("1.4.0", "1.5.0");
    expect(await loadEmployerDocs()).toEqual({ ok: false });
  });

  it("đóng khi Điều khoản còn bản cũ (mục 4b.10 về hồ sơ xác minh nằm ở bản 1.5.0)", async () => {
    publish("1.5.0", "1.4.0");
    expect(await loadEmployerDocs()).toEqual({ ok: false });
  });

  it("đóng khi chưa công bố văn bản nào", async () => {
    publish(null, "1.5.0");
    expect(await loadEmployerDocs()).toEqual({ ok: false });
    publish("1.5.0", null);
    expect(await loadEmployerDocs()).toEqual({ ok: false });
  });
});
