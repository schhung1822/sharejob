import { describe, expect, it } from "vitest";
import { AUDIENCES, audienceOf } from "@/lib/audience";
import { safeResumePath } from "@/lib/resume-path";

describe("ba khu của trang công khai", () => {
  it.each([
    ["/", "candidate"],
    ["/viec-lam", "candidate"],
    ["/cam-nang/viet-cv", "candidate"],
    ["/bao-mat", "candidate"],
    ["/nha-tuyen-dung", "employer"],
    ["/cong-tac-vien", "recruiter"],
    // Chỉ khớp trọn đoạn đường dẫn
    ["/nha-tuyen-dung-khac", "candidate"],
  ])("%s thuộc khu %s", (path, audience) => {
    expect(audienceOf(path)).toBe(audience);
  });

  it("mỗi khu có trang đầu riêng và menu riêng", () => {
    expect(AUDIENCES.map((a) => a.href)).toEqual(["/", "/nha-tuyen-dung", "/cong-tac-vien"]);
    for (const a of AUDIENCES) {
      expect(a.nav.length).toBeGreaterThan(0);
      // Menu của khu doanh nghiệp / cộng tác viên chỉ trỏ trong khu đó
      if (a.key !== "candidate") expect(a.nav.every((l) => l.href.startsWith(`${a.href}#`))).toBe(true);
    }
  });

  it("các nút chính cần đăng nhập đều quay lại được đúng chỗ", () => {
    for (const path of ["/app/tin-tuyen-dung/moi", "/app/tao-cv", "/app/cham-cv"]) {
      expect(safeResumePath(path)).toBe(path);
    }
  });
});
