import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { talentPoolConsentText } from "@/lib/talent-pool";

/**
 * Câu đồng ý của kho ứng viên cam kết: hồ sơ trong kho chỉ để chuyên viên tuyển dụng của sharejob.vn xem và liên hệ,
 * không chuyển cho nhà tuyển dụng hay cộng tác viên, không gửi cho AI. Chính sách bảo mật cam kết thêm: không dùng cho kết
 * nối AI (MCP), chiến dịch hay chọn người nhận tin. Test này giữ các cam kết đó ở cấp mã.
 */

const ROOT = path.resolve(__dirname, "../../src");
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

const read = (f: string) => fs.readFileSync(f, "utf8");
const src = (p: string) => read(path.join(ROOT, p));

/**
 * MỌI tệp trong src/ được nhắc tới kho ứng viên (kể cả loại đồng ý `TALENT_POOL`). Thêm tệp mới vào đây là một quyết định
 * về phạm vi dùng dữ liệu: AI, MCP, gửi tin, chiến dịch (`server/candidates`), nhà tuyển dụng, cộng tác viên, đo lường
 * không được có mặt. Nếu tính năng mới cần, dừng lại và hỏi chủ dịch vụ.
 */
const ALLOWED = [
  // Chính tính năng
  "lib/talent-pool.ts",
  "server/talentpool/actions.ts",
  "server/talentpool/admin.ts",
  "server/talentpool/core.ts",
  "server/talentpool/data.ts",
  "server/talentpool/gate.ts",
  "components/talent-pool/pool-form.tsx",
  "app/app/kho-ung-vien/page.tsx",
  "app/admin/kho-ung-vien/page.tsx",
  "app/admin/kho-ung-vien/pool-list.tsx",
  // Nơi ứng viên tham gia, xem tình trạng hoặc rời kho
  "app/app/cham-cv/page.tsx",
  "app/app/quyen-du-lieu/page.tsx",
  "app/app/layout.tsx",
  "app/(public)/dong-y-lai/page.tsx",
  // Quản trị viên đưa một người ra khỏi kho theo yêu cầu của họ
  "app/admin/nguoi-dung/[id]/candidate-actions.tsx",
  "app/admin/nguoi-dung/[id]/page.tsx",
  // Xoá và xuất dữ liệu
  "server/privacy/erase.ts",
  "server/account/role-reset.ts",
  "server/maintenance.ts",
  "app/api/privacy/export/route.ts",
  // Cấu hình, quyền, nhãn
  "server/settings.ts",
  "lib/settings-groups.ts",
  "app/admin/cai-dat/settings-form.tsx",
  "server/legal/readiness.ts",
  "server/auth/rbac.ts",
  "config/nav.ts",
  "lib/audit-labels.ts",
  "server/admin/constants.ts",
  "app/app/tai-khoan/page.tsx",
].sort();

describe("kho ứng viên không đi ra ngoài phạm vi đã đồng ý", () => {
  it("chỉ các tệp trong danh sách cho phép nhắc tới kho ứng viên", () => {
    const hits = filesIn(ROOT)
      .filter((f) => /talent[-_]?pool/i.test(read(f)))
      .map(rel)
      .sort();
    expect(hits).toEqual(ALLOWED);
  });

  it("danh sách cho phép không có AI, MCP, gửi tin, chiến dịch, đo lường, nhà tuyển dụng hay cộng tác viên", () => {
    const banned =
      /^(server\/(ai|cv|mcp|messaging|candidates|campaign|tracking|queue|jobapply|jobposting|employer|collaborator|recruiting|company|knowledge|survey|partners|savedjob|orders)\/|app\/mcp\/|app\/app\/(doanh-nghiep|cong-tac-vien|tin-tuyen-dung)\/|worker\.ts$|components\/tracking\/)/;
    expect(ALLOWED.filter((f) => banned.test(f))).toEqual([]);
  });

  it("mã của kho ứng viên không gọi AI, không gửi tin, không đo lường, không đọc CV đã tạo hay hồ sơ ứng tuyển", () => {
    const files = [
      ...filesIn(path.join(ROOT, "server/talentpool")),
      ...filesIn(path.join(ROOT, "components/talent-pool")),
      ...filesIn(path.join(ROOT, "app/admin/kho-ung-vien")),
      ...filesIn(path.join(ROOT, "app/app/kho-ung-vien")),
      path.join(ROOT, "lib/talent-pool.ts"),
    ];
    expect(files.length).toBeGreaterThan(8);
    const hits = files
      .filter((f) =>
        /@\/server\/(ai|messaging|mcp|cv|tracking|queue|candidates)\b|@\/components\/tracking|cvDocument|jobApplication|\bfetch\(|console\./.test(
          read(f),
        ),
      )
      .map(rel);
    expect(hits).toEqual([]);
  });

  it("họ tên và liên hệ chỉ ra qua một đường có ghi nhật ký", () => {
    // Chỉ `admin.ts` được đọc hồ sơ (getProfile); danh sách, cổng, trang và component không được giải mã gì
    const readers = [
      ...filesIn(path.join(ROOT, "server/talentpool")),
      ...filesIn(path.join(ROOT, "components/talent-pool")),
      ...filesIn(path.join(ROOT, "app/admin/kho-ung-vien")),
      ...filesIn(path.join(ROOT, "app/app/kho-ung-vien")),
    ]
      .filter((f) => /getProfile|decrypt|@\/server\/profile|@\/lib\/crypto/.test(read(f)))
      .map(rel);
    // core.ts chỉ dùng `subjectRef` (mã ẩn danh cho bản ghi đồng ý), không giải mã
    expect(readers.sort()).toEqual(["server/talentpool/admin.ts", "server/talentpool/core.ts"]);
    expect(src("server/talentpool/core.ts")).not.toMatch(/decrypt|getProfile/);

    const admin = src("server/talentpool/admin.ts");
    const start = admin.indexOf("export async function openTalentProfileAction");
    const end = admin.indexOf("export async function removeFromTalentPoolAction");
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const open = admin.slice(start, end);
    // Quyền → cổng → khoá người xem → còn trong kho → hạn mức → ghi nhật ký (cùng giao dịch) → mới đọc hồ sơ
    const order = [
      'assertAdmin("talentpool.view")',
      "loadTalentPoolGate()",
      "db.$transaction(",
      "lockPoolUser(tx, admin.id)",
      "poolVisibleWhere(now)",
      "poolViewsToday(admin.id, now, tx)",
      "tx.talentPoolAccess.create",
      "tx.auditLog.create",
      "await readPoolProfile(",
    ].map((s) => open.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // Nhật ký của lượt xem liên hệ không đi qua `audit()` (hàm đó nuốt lỗi): ghi không được thì không trả gì
    expect(open).not.toMatch(/\baudit\(/);
    // Hồ sơ chỉ được giải mã ở một chỗ, và chỗ đó kiểm tra lại người này còn trong kho
    expect(admin.match(/getProfile\(/g)).toHaveLength(1);
    const reader = admin.slice(
      admin.indexOf("async function readPoolProfile"),
      admin.indexOf("export async function previewTalentProfileAction"),
    );
    expect(reader).toContain("poolVisibleWhere(");
  });

  it("phần xem trước khi quyết định liên hệ không có họ tên, liên hệ hay liên kết", () => {
    const admin = src("server/talentpool/admin.ts");
    const type = admin.match(/export type TalentPreviewView = \{([\s\S]*?)\n\};/)?.[1] ?? "";
    const keys = [...type.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(5);
    expect(keys.filter((k) => /name|email|phone|link|avatar|birth/i.test(k))).toEqual([]);
    const start = admin.indexOf("export async function previewTalentProfileAction");
    const end = admin.indexOf("export async function openTalentProfileAction");
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const preview = admin.slice(start, end);
    // Quyền → cổng → hạn mức chống quét (đếm trên nhật ký) → còn trong kho → ghi nhật ký nội bộ → mới đọc hồ sơ
    const order = [
      'assertAdmin("talentpool.view")',
      "loadTalentPoolGate()",
      "poolViewsToday(admin.id, now, db, POOL_PREVIEW_ACTION)",
      "poolVisibleWhere(",
      "db.auditLog.create",
      "await readPoolProfile(",
    ].map((s) => preview.indexOf(s));
    expect(order.every((i) => i > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(preview).not.toMatch(/fullName|workEmail|\.phone|\.links/);
    // Lần đọc này không được tính là một lượt xem liên hệ (con số ứng viên thấy, hạn mức ngày)
    expect(preview).not.toMatch(/talentPoolAccess|POOL_OPEN_ACTION/);
    // Chữ tự gõ đi qua bộ che liên hệ trước khi trả ra
    expect(preview).toContain("scrubContactText");
  });

  it("hồ sơ trả ra chỉ gồm các mục có trong câu đồng ý", () => {
    const admin = src("server/talentpool/admin.ts");
    const block = ["TalentPreviewView", "TalentContactView"]
      .map((t) => admin.match(new RegExp(`export type ${t} = \\{([\\s\\S]*?)\\n\\};`))?.[1] ?? "")
      .join("\n");
    const keys = [...block.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!);
    // Mỗi trường ứng với một cụm trong câu đồng ý; `updatedAt` chỉ là ngày cập nhật hồ sơ
    const phrase: Record<string, string | null> = {
      fullName: "họ tên",
      email: "email",
      phone: "số điện thoại",
      city: "nơi ở",
      targetTitle: "chức danh mục tiêu",
      fields: "lĩnh vực",
      links: "liên kết nghề nghiệp",
      education: "học vấn",
      experience: "kinh nghiệm",
      projects: "dự án",
      skills: "kỹ năng",
      languages: "ngoại ngữ",
      certificates: "chứng chỉ",
      updatedAt: null,
    };
    expect(keys.sort()).toEqual(Object.keys(phrase).sort());
    const text = talentPoolConsentText("Công ty TNHH Ví Dụ", 12);
    for (const p of Object.values(phrase)) if (p) expect(text).toContain(p);
    // Ảnh và năm sinh không nằm trong câu đồng ý nên không được trả ra
    expect(admin).not.toMatch(/avatar|birthYear/);
  });

  it("danh sách trước khi mở hồ sơ không có gì định danh", () => {
    const data = src("server/talentpool/data.ts");
    const start = data.indexOf("export async function listTalentPool");
    const end = data.indexOf("export const POOL_OPEN_ACTION");
    expect(start).toBeGreaterThan(0);
    expect(end).toBeGreaterThan(start);
    const list = data.slice(start, end);
    expect(list).not.toMatch(/userId|Enc\b|fullName|email|phone|nameTokens/);
    // Mốc thời gian chỉ chính xác tới ngày
    expect(list).not.toMatch(/toISOString\(\)/);
    const row = data.match(/export type PoolRow = \{([\s\S]*?)\n\};/)?.[1] ?? "";
    expect([...row.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]).sort()).toEqual(
      [
        "confirmedAt",
        "expiresAt",
        "fields",
        "id",
        "joinedAt",
        // Nhãn phân loại bằng quy tắc (F-401): cấp bậc, ứng viên tự chọn hay hệ thống ước lượng, nhóm ứng viên.
        // Là nhãn thô không định danh, Chính sách bảo mật mục 5 nêu chuyên viên thấy các nhãn này
        "level",
        "levelSelf",
        "openedByMe",
        "profileUpdatedAt",
        "provinces",
        "seeking",
        "segment",
        "segmentSelf",
        "views",
        "years",
      ].sort(),
    );
  });

  it("trang quản trị không xuất danh sách ra tệp", () => {
    const files = filesIn(path.join(ROOT, "app/admin/kho-ung-vien"));
    expect(files.filter((f) => /csv|download|Blob\(/i.test(read(f)))).toEqual([]);
  });
});
