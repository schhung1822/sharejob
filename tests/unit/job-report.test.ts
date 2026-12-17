import { describe, expect, it } from "vitest";
import {
  JOB_REPORT_DETAIL_MAX,
  JOB_REPORT_REASONS,
  checkReportDetails,
  reportBody,
  reportMailto,
  reportSubject,
} from "@/lib/job-report";

const input = {
  slug: "ke-toan-tong-hop-abc123",
  title: "Kế toán tổng hợp",
  url: "https://sharejob.vn/viec-lam/ke-toan-tong-hop-abc123",
  reason: "fee" as const,
  details: "Yêu cầu chuyển 500.000đ phí giữ chỗ.",
};

describe("báo cáo tin tuyển dụng", () => {
  it("có đủ các lý do bị từ chối ở trang Viết tin và mỗi lý do có nhãn", () => {
    const values = JOB_REPORT_REASONS.map((r) => r.value);
    expect(values).toEqual(["fee", "false-info", "impersonation", "scam", "discrimination", "not-hiring", "other"]);
    for (const r of JOB_REPORT_REASONS) expect(r.label.length).toBeGreaterThan(5);
  });

  it("email có tiêu đề theo mã tin, nêu tên tin, đường dẫn, lý do và mô tả", () => {
    expect(reportSubject(input.slug)).toBe("Báo cáo tin tuyển dụng: ke-toan-tong-hop-abc123");
    const body = reportBody(input);
    expect(body).toContain("Tin bị báo cáo: Kế toán tổng hợp");
    expect(body).toContain(input.url);
    expect(body).toContain("Lý do: Thu phí hoặc yêu cầu đặt cọc");
    expect(body).toContain("500.000đ");
  });

  it("không có mô tả thì bỏ phần mô tả", () => {
    expect(reportBody({ ...input, details: "  " })).not.toContain("Mô tả thêm");
  });

  it("mailto mã hoá đúng và trỏ tới hộp thư hỗ trợ", () => {
    const href = reportMailto("ho-tro@sharejob.vn", input);
    expect(href.startsWith("mailto:ho-tro@sharejob.vn?subject=")).toBe(true);
    const params = new URLSearchParams(href.split("?")[1]);
    expect(params.get("subject")).toBe(reportSubject(input.slug));
    expect(params.get("body")).toBe(reportBody(input));
  });

  it("chặn số CCCD và mô tả quá dài", () => {
    expect(checkReportDetails("Số CCCD của tôi: 012345678901")).not.toBeNull();
    expect(checkReportDetails("x".repeat(JOB_REPORT_DETAIL_MAX + 1))).not.toBeNull();
    expect(checkReportDetails("Yêu cầu đóng 500.000đ tiền cọc")).toBeNull();
    expect(checkReportDetails("")).toBeNull();
  });
});
