import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Câu đồng ý số CCCD (hộ kinh doanh, cộng tác viên) cam kết: số không hiển thị công khai, không gửi cho AI, MCP, nhà tuyển
 * dụng, không dùng cho tin quảng cáo, chỉ chủ sở hữu xem. Test này giữ cam kết ở cấp mã: các thư mục dưới đây không được
 * nhắc tới cột số CCCD hay mô-đun danh tính.
 */

const ROOT = path.resolve(__dirname, "../../src");
const FORBIDDEN_AREAS = [
  "server/ai",
  "server/cv",
  "server/profile",
  "server/mcp",
  "server/knowledge",
  "server/tracking",
  "server/messaging",
  "server/jobboard",
  "server/jobapply",
  "components/jobs",
  "components/landing",
  "server/survey",
];
const PATTERN =
  /idNumberEnc|idHash|collaboratorIdentity|CollaboratorIdentity|@\/server\/identity|HOUSEHOLD_ID|COLLABORATOR_ID|identity-id/;

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("số CCCD không đi ra ngoài phạm vi đã cam kết", () => {
  for (const area of FORBIDDEN_AREAS) {
    it(`${area} không đọc số CCCD hay mô-đun danh tính`, () => {
      const hits = filesIn(path.join(ROOT, area))
        .filter((f) => PATTERN.test(fs.readFileSync(f, "utf8")))
        .map((f) => path.relative(ROOT, f));
      expect(hits).toEqual([]);
    });
  }

  it("phân khúc chiến dịch không chọn người nhận theo danh tính hay hồ sơ hộ kinh doanh", () => {
    const audience = fs.readFileSync(path.join(ROOT, "server/messaging/audience.ts"), "utf8");
    expect(audience).not.toMatch(/collaboratorIdentity|idNumber|idHash|HOUSEHOLD_ID|COLLABORATOR_ID|businessType/);
  });

  it("tin tuyển dụng công khai không mang số CCCD của chủ hộ", () => {
    // Bộ chuyển đổi dữ liệu của tin không được nhắc tới các cột CCCD
    const map = fs.readFileSync(path.join(ROOT, "server/jobposting/map.ts"), "utf8");
    expect(map).not.toMatch(/idNumberEnc|idHash|idSubmittedAt|idCheckedAt/);
    // Kho dữ liệu của tin chỉ được XOÁ các cột này khi đổi loại hình (ghi null), không được chọn hay giải mã chúng
    const repo = fs.readFileSync(path.join(ROOT, "server/jobposting/repo.ts"), "utf8");
    expect(repo).not.toMatch(/idNumberEnc: true|idHash: true|decrypt/);
  });

  it("mọi nơi giải mã số CCCD đều đi qua revealIdNumber (ghi nhật ký), trừ bản xuất dữ liệu của chính chủ", () => {
    const allowed = new Set([
      "server/identity/reveal.ts",
      "server/identity/collaborator.ts", // bản che (3 số cuối) cho chính chủ
      "server/identity/collaborator-admin.ts", // chỉ giải mã họ tên sau khi revealIdNumber đã ghi nhật ký
      "app/api/privacy/export/route.ts", // bản sao dữ liệu của chính người dùng
    ]);
    const hits = filesIn(ROOT)
      .filter((f) => /decrypt(Optional)?\([^)]*(idNumberEnc)/.test(fs.readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f).replaceAll("\\", "/"))
      .filter((f) => !allowed.has(f));
    expect(hits).toEqual([]);
  });

  it("trang quản trị không đưa số CCCD hay bản mã hoá của nó vào dữ liệu trang (chỉ cờ và dấu vết)", () => {
    const queue = fs.readFileSync(path.join(ROOT, "app/admin/doanh-nghiep/employer-queue.tsx"), "utf8");
    expect(queue).not.toMatch(/idNumberEnc|idHash/);
    const page = fs.readFileSync(path.join(ROOT, "app/admin/doanh-nghiep/page.tsx"), "utf8");
    expect(page).not.toMatch(/decrypt(Optional)?\([^)]*idNumberEnc/);
    const panel = fs.readFileSync(path.join(ROOT, "app/admin/nguoi-dung/[id]/identity-panel.tsx"), "utf8");
    expect(panel).not.toMatch(/idNumberEnc|fullNameEnc|idHash/);
  });

  it("form của người dùng không bao giờ nhận lại số CCCD đã nhập", () => {
    const repo = fs.readFileSync(path.join(ROOT, "server/employer/repo.ts"), "utf8");
    expect(repo).toMatch(/idNumber: ""/);
    expect(repo).not.toMatch(/decrypt(Optional)?\(e\.idNumberEnc\)/);
  });
});
