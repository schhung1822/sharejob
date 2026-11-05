import { describe, expect, it } from "vitest";
import { redact } from "@/lib/redact";
import { ownDataHits } from "@/server/cv/own-data-guard";
import { estimateTokens } from "@/lib/tokens";
import { compactJd } from "@/server/cv/analysis";

describe("redact - độ phủ bổ sung", () => {
  it("che CCCD 12 số viết liền và có dấu phân cách", () => {
    for (const id of ["001234567890", "001 234 567 890", "001-234-567-890", "001.234.567.890"]) {
      const r = redact(`Số CCCD: ${id} cấp ngày`);
      expect(r.text).not.toMatch(/\d{3}/);
      expect(r.text).toContain("[số giấy tờ]");
    }
  });

  it("che số điện thoại dạng +84 và 0 có dấu cách", () => {
    for (const p of ["+84 912 345 678", "+84912345678", "0912.345.678", "0912 345 678"]) {
      expect(redact(`Gọi ${p} để phỏng vấn`).text).toContain("[số điện thoại]");
    }
  });

  it("che liên kết TikTok và Zalo cá nhân", () => {
    const r = redact("Xem tiktok.com/@nguoi.tuyen.dung hoặc zalo.me/0912345678");
    expect(r.text).not.toMatch(/tiktok\.com|zalo\.me/);
  });

  it("không che số trong yêu cầu công việc thông thường", () => {
    const r = redact("Yêu cầu 2-3 năm kinh nghiệm, lương 15-20 triệu, làm việc 8 giờ/ngày.");
    expect(r.count).toBe(0);
  });
});

describe("chặn dán nhầm CV của chính mình vào ô JD", () => {
  const profile = {
    fullName: "Lê Minh Châu",
    experience: [
      {
        company: "Công ty TNHH Truyền thông Sao Việt",
        bullets: ["Lên kế hoạch và chạy quảng cáo Facebook Ads cho 4 nhãn hàng mỹ phẩm."],
      },
    ],
    education: [{ schoolName: "Đại học Kinh tế Quốc dân" }],
    projects: [],
  };

  it("phát hiện họ tên ứng viên (không phân biệt dấu)", () => {
    expect(ownDataHits("LE MINH CHAU - Chuyên viên Digital Marketing", profile).name).toBe(true);
  });

  it("phát hiện câu mô tả kinh nghiệm của ứng viên", () => {
    const text = "KINH NGHIỆM\nLên kế hoạch và chạy quảng cáo Facebook Ads cho 4 nhãn hàng mỹ phẩm.";
    expect(ownDataHits(text, profile).sentences).toBe(1);
  });

  it("không chặn JD bình thường có nhắc tới trường hoặc kỹ năng giống hồ sơ", () => {
    const jd =
      "Tuyển Chuyên viên Digital Marketing. Yêu cầu chạy Facebook Ads, ưu tiên tốt nghiệp Đại học Kinh tế Quốc dân.";
    const h = ownDataHits(jd, profile);
    expect(h.name).toBe(false);
    expect(h.sentences).toBe(0);
    expect(h.orgs).toBeLessThan(3);
  });

  it("không coi họ tên một từ là trùng", () => {
    expect(ownDataHits("Châu Á Thái Bình Dương", { fullName: "Châu" }).name).toBe(false);
  });
});

describe("tiết kiệm token", () => {
  it("compactJd nén khoảng trắng nhưng giữ đoạn", () => {
    expect(compactJd("  A   B \t C\n\n\n\nD  ")).toBe("A B C\n\nD");
  });

  it("ước lượng token tăng theo độ dài và tiếng Việt tốn hơn tiếng Anh", () => {
    expect(estimateTokens("")).toBe(0);
    expect(estimateTokens("Kinh nghiệm làm việc")).toBeGreaterThan(estimateTokens("Work experience"));
  });
});
