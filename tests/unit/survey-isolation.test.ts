import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { surveyQuestionInputSchema } from "@/lib/survey";

/**
 * Chính sách bảo mật cam kết: câu trả lời khảo sát không đi tới AI, không dùng để chọn người nhận tin quảng cáo, không vào
 * Kết nối AI (MCP) và không chuyển cho nhà tuyển dụng. Test này giữ cam kết ở cấp mã: các thư mục dưới đây không được
 * nhắc tới dữ liệu khảo sát.
 */

const ROOT = path.resolve(__dirname, "../../src");
const FORBIDDEN_AREAS = [
  "server/ai",
  "server/messaging",
  "server/mcp",
  "server/jobapply",
  "server/jobposting",
  "server/knowledge",
  "server/tracking",
];
const PATTERN = /surveyResponse|SurveyResponse|@\/server\/survey|@\/lib\/survey|SURVEY_RESPONSE/;

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("câu trả lời khảo sát không đi ra ngoài phạm vi đã cam kết", () => {
  for (const area of FORBIDDEN_AREAS) {
    it(`${area} không đọc dữ liệu khảo sát`, () => {
      const files = filesIn(path.join(ROOT, area));
      const hits = files.filter((f) => PATTERN.test(fs.readFileSync(f, "utf8"))).map((f) => path.relative(ROOT, f));
      expect(hits).toEqual([]);
    });
  }

  it("bản ghi đồng ý khảo sát không dùng để chọn người nhận tin (phân khúc chiến dịch)", () => {
    const audience = fs.readFileSync(path.join(ROOT, "server/messaging/audience.ts"), "utf8");
    expect(audience).not.toMatch(/SURVEY|survey/);
  });
});

describe("câu hỏi kiểu đường dẫn", () => {
  it("không đặt bắt buộc được (kể cả khi gửi thẳng lên máy chủ)", () => {
    const r = surveyQuestionInputSchema.safeParse({
      label: "Link hồ sơ nghề nghiệp",
      kind: "URL",
      required: true,
      source: "CUSTOM",
      options: [],
      enabled: true,
    });
    expect(r.success).toBe(false);
    expect(
      surveyQuestionInputSchema.safeParse({
        label: "Link hồ sơ nghề nghiệp",
        kind: "URL",
        required: false,
        source: "CUSTOM",
        options: [],
        enabled: true,
      }).success,
    ).toBe(true);
  });
});
