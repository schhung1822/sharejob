import { describe, expect, it } from "vitest";
import { AUDIENCES, audienceOf } from "@/lib/audience";
import { safeResumePath } from "@/lib/resume-path";
import { settingSchemas } from "@/server/settings";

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

  it("khu cộng tác viên không có tab ở đầu trang, chỉ còn trang riêng và link ở chân trang", () => {
    expect(AUDIENCES.filter((a) => a.inSwitch).map((a) => a.key)).toEqual(["candidate", "employer"]);
  });

  it("mục Bản đồ việc làm của menu chỉ hiện khi Admin bật map.showInNav (mặc định tắt)", () => {
    expect(settingSchemas.map.parse({}).showInNav).toBe(false);
    const mapLinks = AUDIENCES.flatMap((a) => a.nav).filter((l) => l.href === "/ban-do-viec-lam");
    expect(mapLinks).toHaveLength(1);
    expect(mapLinks[0]?.needsMap).toBe(true);
  });

  it("các nút chính cần đăng nhập đều quay lại được đúng chỗ", () => {
    for (const path of ["/app/tin-tuyen-dung/moi", "/app/tao-cv", "/app/cham-cv"]) {
      expect(safeResumePath(path)).toBe(path);
    }
  });
});
