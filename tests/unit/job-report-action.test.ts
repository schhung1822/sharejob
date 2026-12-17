import { beforeEach, describe, expect, it, vi } from "vitest";
import { JOB_REPORT_LIMITS } from "@/lib/job-report";
import { resetMemoryRateLimits } from "@/server/rate-limit";

/* Báo cáo tin: máy chủ gửi email tới hộp thư hỗ trợ, không lưu gì, có hạn mức và đường báo lỗi tiếng Việt. */

const sendEmail = vi.fn(async (_msg: { to: string; subject: string; text: string; html: string }) => ({
  messageId: "m1",
  channelId: "c1",
  channelName: "smtp",
}));
let supportEmail = "ho-tro@sharejob.vn";
let sample = false;
let ip = "203.0.113.7";
const job = { slug: "ke-toan-abc", title: "Kế toán\r\nBcc: x@y.z", company: { name: "Công ty <b>A</b>" } };

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-forwarded-for": ip }),
}));
vi.mock("@/server/messaging/email", () => ({ sendEmail: (m: never) => sendEmail(m) }));
vi.mock("@/server/settings", () => ({ getSetting: async () => ({ supportEmail }) }));
vi.mock("@/server/mcp/url", () => ({ appBaseUrl: async () => "https://sharejob.vn" }));
vi.mock("@/server/jobboard", () => ({
  jobsAreSample: async () => sample,
  getJobBySlug: async (slug: string) => (slug === job.slug ? job : null),
}));

import { reportJobAction } from "@/server/jobposting/report";

const valid = { slug: job.slug, reason: "fee", details: "Yêu cầu chuyển 500.000đ phí giữ chỗ." };

beforeEach(() => {
  sendEmail.mockClear();
  sendEmail.mockImplementation(async () => ({ messageId: "m1", channelId: "c1", channelName: "smtp" }));
  resetMemoryRateLimits();
  supportEmail = "ho-tro@sharejob.vn";
  sample = false;
  ip = "203.0.113.7";
});

describe("reportJobAction", () => {
  it("gửi email tới hộp thư hỗ trợ, tiêu đề một dòng, nội dung thoát HTML và không có thông tin người gửi", async () => {
    const r = await reportJobAction(valid);
    expect(r.ok).toBe(true);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    const msg = sendEmail.mock.calls[0]![0];
    expect(msg.to).toBe("ho-tro@sharejob.vn");
    expect(msg.subject).not.toMatch(/[\r\n]/);
    expect(msg.subject).toContain("Thu phí");
    expect(msg.text).toContain("https://sharejob.vn/viec-lam/ke-toan-abc");
    expect(msg.text).toContain("https://sharejob.vn/admin/tin-tuyen-dung");
    expect(msg.html).not.toContain("<b>A</b>");
    expect(msg.html).toContain("&lt;b&gt;A&lt;/b&gt;");
    expect(msg.text).not.toContain("203.0.113.7");
    expect(msg.html).not.toContain("203.0.113.7");
  });

  it("lý do không hợp lệ, tin không tồn tại, tin minh hoạ và số CCCD đều bị từ chối, không gửi email", async () => {
    expect((await reportJobAction({ ...valid, reason: "khac" })).ok).toBe(false);
    expect((await reportJobAction({ ...valid, slug: "khong-co" })).ok).toBe(false);
    const idNumber = await reportJobAction({ ...valid, details: "Số CCCD của tôi là 012345678901" });
    expect(idNumber.ok).toBe(false);
    sample = true;
    expect((await reportJobAction(valid)).ok).toBe(false);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("chưa điền email hỗ trợ thì báo lỗi tiếng Việt để giao diện hiện đường gửi bằng email của người dùng", async () => {
    supportEmail = " ";
    const r = await reportJobAction(valid);
    expect(r).toMatchObject({ ok: false });
    expect(r.ok === false && r.error).toContain("gửi bằng email của bạn");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("kênh email lỗi thì báo lỗi, không lộ chi tiết kỹ thuật và trả lại lượt (thử lại được)", async () => {
    sendEmail.mockRejectedValueOnce(new Error("SMTP 535 mật khẩu abc"));
    const failed = await reportJobAction(valid);
    expect(failed.ok).toBe(false);
    expect(JSON.stringify(failed)).not.toContain("535");
    // Lỗi không được ăn hạn mức: vẫn gửi đủ số lượt trong ngày sau đó
    for (let i = 0; i < JOB_REPORT_LIMITS.perIpPerDay; i++) expect((await reportJobAction(valid)).ok).toBe(true);
    expect((await reportJobAction(valid)).ok).toBe(false);
  });

  it("giới hạn theo địa chỉ IP, IP khác vẫn gửi được", async () => {
    for (let i = 0; i < JOB_REPORT_LIMITS.perIpPerDay; i++) expect((await reportJobAction(valid)).ok).toBe(true);
    const blocked = await reportJobAction(valid);
    expect(blocked.ok).toBe(false);
    expect(blocked.ok === false && blocked.error).toContain("ngày mai");
    ip = "198.51.100.9";
    expect((await reportJobAction(valid)).ok).toBe(true);
  });
});
