import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { cleanOcrText } = await import("@/server/cv/jd-ocr");

describe("cleanOcrText", () => {
  it("chuẩn hoá gạch đầu dòng và nối dòng bị ngắt giữa câu", () => {
    const raw = `Mô tả công việc

° Lên kế hoạch và triển khai quảng cáo Facebook Ads,
Google Ads.

 Phân tích số liệu bằng GA4, Looker Studio, báo cáo
hằng tuần.

• Phối hợp đội nội dung tối ưu SEO cho website.`;
    expect(cleanOcrText(raw)).toBe(`Mô tả công việc

- Lên kế hoạch và triển khai quảng cáo Facebook Ads,
Google Ads.

Phân tích số liệu bằng GA4, Looker Studio, báo cáo hằng tuần.

- Phối hợp đội nội dung tối ưu SEO cho website.`);
  });

  it("gộp các gạch đầu dòng liền nhau, không đụng chữ thường đầu câu sau dấu chấm", () => {
    expect(cleanOcrText("Yêu cầu\n\n° Đại học.\n\n° Tiếng Anh tốt.\nkhông bắt buộc")).toBe(
      "Yêu cầu\n\n- Đại học.\n- Tiếng Anh tốt.\nkhông bắt buộc",
    );
  });

  it("bỏ ký tự rác và khoảng trắng thừa", () => {
    expect(cleanOcrText("Lương   15-20 triệu ||| thưởng\n\n\n\nKPI")).toBe("Lương 15-20 triệu thưởng\n\nKPI");
  });
});
