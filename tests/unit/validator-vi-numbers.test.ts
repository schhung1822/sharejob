import { describe, expect, it } from "vitest";
import { validateTemplateString } from "@/server/cv/validator";

const check = (s: string) => validateTemplateString(s, { maxChars: 400, jdTerms: [] });

describe("số viết bằng chữ tiếng Việt", () => {
  it("không chặn câu thường", () => {
    for (const s of ["Tham gia một dự án thương mại điện tử", "Đầu tư dự án nội bộ", "Gắn bó qua năm tháng"]) {
      expect(check(s).ok, s).toBe(true);
    }
  });
  it("vẫn chặn số liệu viết bằng chữ", () => {
    for (const s of ["Có năm năm kinh nghiệm", "Quản lý ba dự án", "Tăng gấp đôi doanh thu", "Hai tháng đào tạo"]) {
      expect(check(s).ok, s).toBe(false);
    }
  });
});
