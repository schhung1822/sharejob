import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Dữ liệu giới thiệu (ai giới thiệu ai, hoa hồng, tên hiển thị) không đi tới AI, kết nối AI (MCP), chiến dịch hay chọn
 * người nhận tin. Phần cộng tác viên đọc dữ liệu cũng không chạm CV, liên hệ, lời nhắn hay câu trả lời của ứng viên.
 */

const ROOT = path.resolve(__dirname, "../../src");

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

const hitsIn = (area: string, pattern: RegExp) =>
  filesIn(path.join(ROOT, area))
    .filter((f) => pattern.test(fs.readFileSync(f, "utf8")))
    .map((f) => path.relative(ROOT, f));

describe("dữ liệu giới thiệu không đi ra ngoài phạm vi", () => {
  for (const area of [
    "server/ai",
    "server/cv",
    "server/mcp",
    "server/messaging",
    "server/knowledge",
    "server/tracking",
    "server/survey",
    "server/candidates",
  ]) {
    it(`${area} không đọc dữ liệu cộng tác viên`, () => {
      expect(
        hitsIn(
          area,
          /db\.(collaborator|referral|referralLink|referralJob|referralEvent|headhuntClaim|headhuntSave|collaboratorJobAlert|candidateInvite|placement)\b|pitchEnc|@\/server\/collaborator/,
        ),
      ).toEqual([]);
    });
  }

  it("khu cộng tác viên không đọc CV, liên hệ, lời nhắn hay câu trả lời của ứng viên", () => {
    const pattern = /messageEnc|cvTitle|screeningEnc|JobApplicationFile|db\.jobApplicationFile|emailEnc|phoneEnc/;
    const data = fs.readFileSync(path.join(ROOT, "server/collaborator/data.ts"), "utf8");
    expect(pattern.test(data)).toBe(false);
    expect(hitsIn("app/app/cong-tac-vien", pattern)).toEqual([]);
  });

  it("kênh Tuyển hộ: khu cộng tác viên chỉ đọc đúng những gì câu đồng ý nêu", () => {
    const data = fs.readFileSync(path.join(ROOT, "server/collaborator/headhunt-data.ts"), "utf8");
    expect(data).not.toMatch(
      /messageEnc|cvTitle|screeningEnc|jobApplicationFile|dataEnc|emailEnc|phoneEnc|interviewPlaceEnc|statusNoteEnc|offerEnc/,
    );
  });

  it("AI viết nháp ghi chú tuyển chỉ đọc nội dung tin, không chạm ứng viên hay cộng tác viên", () => {
    const src = fs.readFileSync(path.join(ROOT, "server/jobposting/brief-draft.ts"), "utf8");
    expect(src).not.toMatch(/db\.(?!jobPosting\b)\w+/);
    expect(src).not.toMatch(/applications|referrals:|pitch|Enc\b|candidateInvites|@\/server\/(?:profile|jobapply)/);
    expect(src).toMatch(/dropCompanyName/);
    expect(src).toMatch(/scrubSourceText/);
  });

  it("người duyệt của sharejob.vn không có CV, tên CV hay lời nhắn trong hàng chờ", () => {
    for (const file of ["headhunt-admin-data.ts", "headhunt-admin.ts"])
      expect(fs.readFileSync(path.join(ROOT, "server/collaborator", file), "utf8"), file).not.toMatch(
        /messageEnc|cvTitle|jobApplicationFile|dataEnc|emailEnc|phoneEnc/,
      );
  });
});
