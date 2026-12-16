import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Câu đồng ý xác minh số điện thoại cam kết: số không hiện trên CV, không gửi cho AI, không gửi cho nhà tuyển dụng hay
 * doanh nghiệp và không dùng để gửi tin quảng cáo. Test này giữ cam kết ở cấp mã: các thư mục dưới đây không được đọc cột
 * số đã xác minh (Kết nối AI dùng nó để xét điều kiện cấp khoá - đã nêu trong Chính sách bảo mật - nên không nằm trong danh sách).
 */

const ROOT = path.resolve(__dirname, "../../src");
const FORBIDDEN_AREAS = [
  "server/ai",
  "server/cv",
  "server/profile",
  "server/messaging",
  "server/jobapply",
  "server/jobposting",
  "server/employer",
  "server/knowledge",
  "server/tracking",
];
const PATTERN = /verifiedPhone|phoneVerifiedAt|@\/server\/verification/;

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("số điện thoại đã xác minh không đi ra ngoài phạm vi đã cam kết", () => {
  for (const area of FORBIDDEN_AREAS) {
    it(`${area} không đọc số đã xác minh`, () => {
      const files = filesIn(path.join(ROOT, area));
      const hits = files.filter((f) => PATTERN.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f));
      expect(hits).toEqual([]);
    });
  }

  it("phân khúc chiến dịch không lọc theo số đã xác minh", () => {
    const audience = fs.readFileSync(path.join(ROOT, "server/messaging/audience.ts"), "utf8");
    expect(audience).not.toMatch(/verifiedPhone|phoneVerified/);
  });
});
