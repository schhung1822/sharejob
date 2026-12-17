import { describe, expect, it } from "vitest";
import { reportEmailHtml, reportEmailSubject, reportEmailText } from "@/lib/job-report";

const input = {
  slug: "a",
  title: "Kế toán\nBcc: kẻ-xấu@x.vn",
  company: "Công ty A",
  url: "https://sharejob.vn/viec-lam/a",
  adminUrl: "https://sharejob.vn/admin/tin-tuyen-dung",
  reason: "scam" as const,
  details: '<script>alert("x")</script>\nDòng hai',
};

describe("email báo cáo tin gửi từ máy chủ", () => {
  it("tiêu đề luôn một dòng và có lý do", () => {
    const s = reportEmailSubject(input.title, input.reason);
    expect(s).not.toMatch(/[\r\n]/);
    expect(s).toContain("lừa đảo");
  });
  it("bản văn bản có tin, công ty, lý do, mô tả và link xử lý", () => {
    const t = reportEmailText(input);
    for (const part of ["Công ty A", input.url, input.adminUrl, "Dòng hai"]) expect(t).toContain(part);
  });
  it("bản HTML thoát mọi ký tự đặc biệt người dùng nhập", () => {
    const h = reportEmailHtml(input);
    expect(h).not.toContain("<script>");
    expect(h).toContain("&lt;script&gt;");
  });
  it("không có mô tả thì không in khối mô tả", () => {
    expect(reportEmailText({ ...input, details: "  " })).not.toContain("Mô tả thêm");
    expect(reportEmailHtml({ ...input, details: "" })).not.toContain("Mô tả thêm");
  });
});

describe("làm sạch ô mô tả", () => {
  it("bỏ ký tự điều khiển và ký tự đảo chiều, giữ xuống dòng và chữ tiếng Việt", async () => {
    const { cleanReportDetails } = await import("@/lib/job-report");
    expect(cleanReportDetails("Chuyển\u0000 phí\u202e giữ chỗ\r\nDòng hai\u200b")).toBe("Chuyển phí giữ chỗ\nDòng hai");
  });
});
