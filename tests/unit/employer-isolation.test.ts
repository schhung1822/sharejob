import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Chính sách bảo mật cam kết: hồ sơ xác minh doanh nghiệp (người liên hệ, địa chỉ trụ sở, cam kết) không đi tới AI, không
 * vào Kết nối AI (MCP), không dùng để chọn người nhận tin quảng cáo và không hiển thị công khai. Test này giữ cam kết ở
 * cấp mã: các thư mục dưới đây không được nhắc tới các trường và module đó.
 */

const ROOT = path.resolve(__dirname, "../../src");
const FORBIDDEN_AREAS = [
  "server/ai",
  "server/cv",
  "server/mcp",
  "server/knowledge",
  "server/tracking",
  "server/jobboard",
  "components/jobs",
  "components/landing",
];
const PATTERN = /contactEnc|hqAddressEnc|EMPLOYER_COMMITMENT|@\/server\/employer|readContact|employerProfileSchema/;

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("hồ sơ xác minh doanh nghiệp không đi ra ngoài phạm vi đã cam kết", () => {
  for (const area of FORBIDDEN_AREAS) {
    it(`${area} không đọc hồ sơ xác minh`, () => {
      const hits = filesIn(path.join(ROOT, area))
        .filter((f) => PATTERN.test(fs.readFileSync(f, "utf8")))
        .map((f) => path.relative(ROOT, f));
      expect(hits).toEqual([]);
    });
  }

  it("phân khúc chiến dịch không chọn người nhận theo hồ sơ doanh nghiệp hay bản ghi cam kết", () => {
    const audience = fs.readFileSync(path.join(ROOT, "server/messaging/audience.ts"), "utf8");
    expect(audience).not.toMatch(/employer|Employer|EMPLOYER_COMMITMENT/);
  });

  it("tin tuyển dụng công khai không mang người liên hệ hay địa chỉ trụ sở", () => {
    // Bộ chọn dữ liệu của tin công khai (mapper) không được kéo các cột mã hoá của doanh nghiệp
    const map = fs.readFileSync(path.join(ROOT, "server/jobposting/map.ts"), "utf8");
    expect(map).not.toMatch(/contactEnc|hqAddressEnc/);
    const repo = fs.readFileSync(path.join(ROOT, "server/jobposting/repo.ts"), "utf8");
    expect(repo).not.toMatch(/contactEnc|hqAddressEnc/);
  });
});
