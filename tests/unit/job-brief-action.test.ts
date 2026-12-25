import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  open: true,
  allowed: true,
  posting: null as unknown,
  call: vi.fn(),
  refund: vi.fn(),
  hit: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/db", () => ({ db: { jobPosting: { findFirst: vi.fn(async () => m.posting) } } }));
vi.mock("@/server/jobposting/brief-availability", () => ({ canDraftBrief: async () => m.open }));
vi.mock("@/server/rate-limit", () => ({ hitRateLimit: m.hit, refundRateLimit: m.refund }));
vi.mock("@/server/settings", () => ({ getSetting: async () => ({ aiDraftMaxPerDay: 10 }) }));
vi.mock("@/server/auth/session", async () => {
  const { ActionError } = await import("@/lib/action");
  return {
    assertAdmin: async () => {
      if (!m.allowed) throw new ActionError("Bạn không có quyền.");
      return { id: "admin1" };
    },
  };
});
vi.mock("@/server/ai/prompts", () => ({
  getActivePrompt: async () => ({ system: "Bạn là chuyên viên tuyển dụng.", content: "JOB:\n{{job}}" }),
  fillPrompt: (t: string, v: Record<string, string>) => t.replace("{{job}}", v.job!),
}));
vi.mock("@/server/ai/router", () => {
  class AllProvidersFailed extends Error {}
  return { AllProvidersFailed, callAi: m.call };
});

import { AllProvidersFailed } from "@/server/ai/router";
import { draftJobBriefAction } from "@/server/jobposting/brief-draft";

const input = { postingId: "cposting000001" };

beforeEach(() => {
  vi.clearAllMocks();
  m.open = m.allowed = true;
  m.hit.mockResolvedValue({ ok: true });
  m.posting = {
    title: "Kỹ sư Java",
    level: "nhan-vien",
    experienceYears: 3,
    description: "Phát triển hệ thống tại Sao Mai.\n\nLiên hệ chị Lan 0912 345 678\n\nXem congty-saomai.vn/jobs",
    requirements: "- Java 3 năm\n\n- Gửi CV về tuyendung@saomai.vn",
    benefits: "",
    employer: { name: "Sao Mai" },
  };
  m.call.mockResolvedValue({
    data: { mustHave: ["Java 3 năm"], niceToHave: [], whereToLook: [], askCandidate: [], pitch: [] },
  });
});

describe("AI viết nháp ghi chú tuyển", () => {
  it("chỉ gửi nội dung công việc: bỏ tên công ty, dòng liên hệ và đường dẫn", async () => {
    const r = await draftJobBriefAction(input);
    expect(r).toMatchObject({ ok: true, data: { brief: "Tiêu chí quan trọng nhất:\n- Java 3 năm" } });
    const sent = JSON.stringify(m.call.mock.calls[0]![0]);
    expect(sent).toContain("Phát triển hệ thống");
    expect(sent).not.toMatch(/Sao Mai|saomai|Lan|0912|345 678|@/i);
  });

  it("thiếu quyền, chưa mở, tin không mở tuyển hộ, hết lượt: không gọi AI", async () => {
    m.allowed = false;
    expect((await draftJobBriefAction(input)).ok).toBe(false);
    m.allowed = true;
    m.open = false;
    expect((await draftJobBriefAction(input)).ok).toBe(false);
    m.open = true;
    m.posting = null;
    expect((await draftJobBriefAction(input)).ok).toBe(false);
    m.posting = { employer: { name: "x" } };
    m.hit.mockResolvedValue({ ok: false });
    expect((await draftJobBriefAction(input)).ok).toBe(false);
    expect(m.call).not.toHaveBeenCalled();
  });

  it("AI lỗi thì trả lại lượt", async () => {
    m.call.mockRejectedValue(new (AllProvidersFailed as unknown as new () => Error)());
    expect(await draftJobBriefAction(input)).toMatchObject({
      ok: false,
      error: expect.stringContaining("AI đang bận"),
    });
    expect(m.refund).toHaveBeenCalledOnce();
  });
});
