import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { stripLegalHeader } from "@/lib/legal-doc";
import { settingSchemas } from "@/server/settings";

const DIR = join(process.cwd(), "docs/legal");
const SEEDED = ["terms-of-service.md", "privacy-policy.md", "cookie-policy.md", "ai-notice.md", "marketing-policy.md"];

/** Biến do `interpolateLegal` tự thêm ngoài các cài đặt (xem src/server/settings.ts và src/app/(public)/legal-page.tsx). */
const EXTRA_KEYS = new Set([
  "doc.version",
  "doc.effectiveAt",
  "ai.providerList",
  "data.location",
  "vendor.hosting",
  "vendor.smtp",
  "billing.summary",
  "messaging.maxMarketingPerWeek",
]);

function settingKeys(): Set<string> {
  const keys = new Set<string>();
  for (const [group, schema] of Object.entries(settingSchemas)) {
    const defaults = (schema as { parse: (v: unknown) => Record<string, unknown> }).parse({});
    for (const k of Object.keys(defaults)) keys.add(`${group}.${k}`);
  }
  return keys;
}

describe("văn bản pháp lý mặc định (docs/legal)", () => {
  const known = settingKeys();

  for (const file of SEEDED) {
    const raw = readFileSync(join(DIR, file), "utf8");

    it(`${file}: có phiên bản ở đầu file, từ bản 1.1 trở đi có tóm tắt thay đổi`, () => {
      const front = raw.match(/^---([\s\S]*?)---/)?.[1] ?? "";
      const version = front.match(/^version:\s*(\d+\.\d+\.\d+)\s*$/m)?.[1];
      expect(version).toBeTruthy();
      expect(front).toMatch(/^material:\s*(true|false)\s*$/m);
      // Tóm tắt hiện trong thông báo gửi người dùng khi có thay đổi trọng yếu
      if (version !== "1.0.0") expect(front).toMatch(/^summary:\s*\S+/m);
    });

    it(`${file}: mọi biến {{...}} đều có giá trị khi hiển thị`, () => {
      const body = raw.replace(/^---[\s\S]*?---\s*/, "");
      const used = [...body.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]!);
      const missing = [...new Set(used)].filter((k) => !EXTRA_KEYS.has(k) && !known.has(k));
      expect(missing).toEqual([]);
    });

    it(`${file}: tiêu đề mục "## " không trùng nhau (mục lục neo theo tiêu đề)`, () => {
      const titles = [...raw.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]!);
      expect(new Set(titles).size).toBe(titles.length);
    });
  }

  it("mọi file chính sách được seed đều có trong thư mục", () => {
    const files = new Set(readdirSync(DIR));
    for (const f of SEEDED) expect(files.has(f)).toBe(true);
  });

  it("Điều khoản và Chính sách bảo mật nêu việc đăng tin, ứng tuyển qua web và chỉ chuyển CV khi ứng viên chủ động nộp", () => {
    const terms = readFileSync(join(DIR, "terms-of-service.md"), "utf8");
    const privacy = readFileSync(join(DIR, "privacy-policy.md"), "utf8");
    expect(terms).toContain("## 4b. Đăng tin tuyển dụng");
    expect(terms).toContain("## 4c. Ứng tuyển qua {{site.name}}");
    expect(terms).toMatch(/không tự gửi CV hay hồ sơ của bạn cho nhà tuyển dụng/);
    expect(terms).not.toMatch(/Dịch vụ \*\*không\*\* phải dịch vụ việc làm/);
    expect(privacy).toMatch(/Tin tuyển dụng \(khi bạn đăng tin\)/);
    expect(privacy).toContain("{{jobs.retentionDays}}");
    expect(privacy).toMatch(/Hồ sơ ứng tuyển \(khi bạn nộp hồ sơ qua sharejob\.vn\)/);
  });
});

describe("stripLegalHeader", () => {
  it("bỏ tiêu đề và dòng phiên bản đã hiện ở đầu trang", () => {
    const md = "# Điều khoản dịch vụ\n\nPhiên bản 1.3.0 · Hiệu lực từ 12/12/2026\n\nNội dung.\n\n## 1. Dịch vụ\n";
    expect(stripLegalHeader(md)).toBe("Nội dung.\n\n## 1. Dịch vụ");
  });

  it("giữ nguyên văn bản không có hai dòng đó", () => {
    expect(stripLegalHeader("## 1. Mục đầu\n\nChữ.")).toBe("## 1. Mục đầu\n\nChữ.");
  });

  it("chỉ bỏ tiêu đề cấp 1 ở đầu, không đụng mục cấp 2", () => {
    expect(stripLegalHeader("## 1. Mục\n\n# Không phải đầu\n")).toBe("## 1. Mục\n\n# Không phải đầu");
  });
});
