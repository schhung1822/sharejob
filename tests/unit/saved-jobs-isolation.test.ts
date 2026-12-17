import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Chính sách bảo mật cam kết: danh sách việc đã lưu chỉ mình ứng viên thấy, không dùng cho AI, kết nối AI (MCP),
 * nhà tuyển dụng, chiến dịch hay chọn người nhận tin. Test này giữ cam kết ở cấp mã.
 */

const ROOT = path.resolve(__dirname, "../../src");
const FORBIDDEN_AREAS = [
  "server/ai",
  "server/cv",
  "server/mcp",
  "server/messaging",
  "server/jobapply",
  "server/employer",
  "server/knowledge",
  "server/tracking",
  "server/survey",
];
const PATTERN = /savedJob|SavedJob|@\/server\/savedjob/;

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("việc đã lưu không đi ra ngoài phạm vi đã cam kết", () => {
  for (const area of FORBIDDEN_AREAS) {
    it(`${area} không đọc việc đã lưu`, () => {
      const files = filesIn(path.join(ROOT, area));
      const hits = files.filter((f) => PATTERN.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f));
      expect(hits).toEqual([]);
    });
  }

  it("server/jobposting chỉ chạm bảng qua quan hệ, không đọc danh sách người lưu", () => {
    const files = filesIn(path.join(ROOT, "server/jobposting"));
    const hits = files
      .filter((f) => /savedBy|db\.savedJob/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f));
    expect(hits).toEqual([]);
  });
});
