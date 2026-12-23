import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Câu đồng ý lưu tài khoản nhận tiền cam kết: chỉ người phụ trách chi hoa hồng xem (2FA + nhật ký), không gửi cho AI hay
 * nhà tuyển dụng, không dùng cho tin quảng cáo, không hiển thị công khai. Test này giữ cam kết ở cấp mã.
 */

const ROOT = path.resolve(__dirname, "../../src");
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function filesIn(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesIn(p);
    return /\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}
const rel = (f: string) => path.relative(ROOT, f).replaceAll("\\", "/");

const PAYOUT_DATA = /collaboratorPayee|CollaboratorPayee|accountEnc|db\.withdrawal|payeeHint|COLLABORATOR_PAYEE/;

describe("tài khoản nhận tiền và yêu cầu rút không đi ra ngoài phạm vi đã cam kết", () => {
  for (const area of [
    "server/ai",
    "server/cv",
    "server/profile",
    "server/mcp",
    "server/knowledge",
    "server/tracking",
    "server/messaging",
    "server/jobboard",
    "server/jobapply",
    "server/jobposting",
    "server/employer",
    "server/recruiting",
    "server/survey",
    "server/candidates",
    "components",
    "app/(public)",
    "app/api",
  ]) {
    it(`${area} không đọc tài khoản nhận tiền hay yêu cầu rút`, () => {
      const hits = filesIn(path.join(ROOT, area))
        .filter((f) => PAYOUT_DATA.test(fs.readFileSync(f, "utf8")))
        .map(rel)
        // Bản tải dữ liệu của chính người dùng đi qua exportReferralData (không tự đọc bảng)
        .filter((f) => f !== "app/api/privacy/export/route.ts");
      expect(hits).toEqual([]);
    });
  }

  it("bản mã hoá của tài khoản chỉ được chọn ở phần lõi, hộp xem có 2FA và nơi lưu", () => {
    const allowed = new Set([
      "server/collaborator/payout-core.ts", // đọc cho chính chủ (bản che)
      "server/collaborator/payout-reveal.ts", // giải mã sau khi ghi nhật ký
      "server/collaborator/payout-admin.ts", // chọn bản mã hoá rồi chuyển cho payout-reveal
      "server/collaborator/payout.ts", // ghi khi chính chủ lưu
    ]);
    const hits = filesIn(ROOT)
      .filter((f) => /accountEnc/.test(fs.readFileSync(f, "utf8")))
      .map(rel)
      .filter((f) => !allowed.has(f));
    expect(hits).toEqual([]);
  });

  it("action quản trị không tự giải mã: mọi lần xem đi qua revealPayees (ghi nhật ký trước)", () => {
    const admin = read("server/collaborator/payout-admin.ts");
    expect(admin).not.toMatch(/\bdecrypt(Optional|Json)?\(/);
    expect(admin).toMatch(/revealPayees\(/);
    const reveal = read("server/collaborator/payout-reveal.ts");
    // Ghi nhật ký đứng trước lệnh giải mã trong mã nguồn, và lỗi ghi thì ném lỗi
    expect(reveal.indexOf("auditLog.createMany")).toBeGreaterThan(0);
    expect(reveal.indexOf("auditLog.createMany")).toBeLessThan(reveal.indexOf("decrypt(r.accountEnc)"));
    expect(reveal).toMatch(/throw new ActionError/);
  });

  it("trang quản trị và trang ví không nhận số tài khoản đầy đủ trong dữ liệu trang", () => {
    const adminData = read("server/collaborator/payout-admin-data.ts");
    expect(adminData).not.toMatch(/accountEnc|readOwnPayee|readPayee|decrypt\(/);
    const walletData = read("server/collaborator/payout-data.ts");
    expect(walletData).toMatch(/maskAccountNumber\(payee\.number\)/);
    expect(walletData).not.toMatch(/number: payee\.number\b/);
    for (const file of [
      "app/app/cong-tac-vien/vi/page.tsx",
      "app/app/cong-tac-vien/vi/wallet-view.tsx",
      "app/admin/cong-tac-vien/withdrawals-view.tsx",
    ])
      expect(read(file), file).not.toMatch(/accountEnc|readOwnPayee|readPayee|decrypt\(/);
  });

  it("phân khúc chiến dịch không chọn người nhận theo ví hay yêu cầu rút", () => {
    expect(read("server/messaging/audience.ts")).not.toMatch(/withdrawal|payee|placement|collaborator/i);
  });

  it("phần ví chỉ đọc TRẠNG THÁI danh tính, không đọc họ tên hay số CCCD", () => {
    for (const file of [
      "server/collaborator/payout.ts",
      "server/collaborator/payout-admin.ts",
      "server/collaborator/payout-data.ts",
      "server/collaborator/payout-admin-data.ts",
      "server/collaborator/payout-core.ts",
      "server/collaborator/notify.ts",
    ])
      expect(read(file), file).not.toMatch(/fullNameEnc|idNumberEnc|idHash|revealIdNumber/);
  });

  it("không có AI trong phần ví", () => {
    for (const f of filesIn(path.join(ROOT, "server/collaborator")))
      expect(fs.readFileSync(f, "utf8"), rel(f)).not.toMatch(/@\/server\/ai\b/);
  });

  it("email của chương trình không mang số tiền, tài khoản hay tên người", () => {
    const notify = read("server/collaborator/notify.ts");
    expect(notify).not.toMatch(
      /grossVnd|taxVnd|netVnd|payeeHint|formatCurrency|applicantName|displayName|postingTitle/,
    );
  });

  it("nhật ký kiểm toán của phần ví không ghi ngân hàng, số tài khoản hay tên chủ tài khoản", () => {
    for (const file of ["server/collaborator/payout.ts", "server/collaborator/payout-admin.ts"]) {
      const src = read(file);
      for (const call of src.match(/await audit\(\{[\s\S]*?\}\);/g) ?? [])
        expect(call, file).not.toMatch(/bank|holder|number|account|payeeHint|bankRef/i);
    }
  });
});

describe("quyền của các action về ví", () => {
  const exportsOf = (src: string) =>
    [...src.matchAll(/export async function (\w+)\([^)]*\)\s*\{([\s\S]*?)\n\}/g)].map((m) => ({
      name: m[1]!,
      body: m[2]!,
    }));

  it("mọi action của cộng tác viên bắt đầu bằng kiểm tra đăng nhập (và vai trò khi ghi dữ liệu mới)", () => {
    const actions = exportsOf(read("server/collaborator/payout.ts"));
    expect(actions.map((a) => a.name).sort()).toEqual([
      "cancelWithdrawalAction",
      "deletePayeeAction",
      "leaveProgramAction",
      "requestWithdrawalAction",
      "savePayeeAction",
    ]);
    for (const a of actions) {
      const first = a.body.split("\n").find((l) => /await /.test(l)) ?? "";
      expect(first, a.name).toMatch(/await assert(Member|User)\(\)/);
    }
    // Lưu tài khoản và gửi yêu cầu rút cần đúng vai trò + cổng mở; xoá và huỷ thì luôn làm được
    for (const name of ["savePayeeAction", "requestWithdrawalAction"]) {
      const body = actions.find((a) => a.name === name)!.body;
      expect(body, name).toMatch(/assertMember\(\)/);
      expect(body, name).toMatch(/loadPayoutGate\(\)/);
      expect(body, name).toMatch(/needsReconsent/);
    }
    for (const name of ["deletePayeeAction", "cancelWithdrawalAction"])
      expect(actions.find((a) => a.name === name)!.body, name).not.toMatch(/loadPayoutGate|needsReconsent/);
  });

  it("mọi action quản trị cần quyền chi hoa hồng; xem, ghi đã chuyển và xuất tệp cần thêm mã 2FA", () => {
    const actions = exportsOf(read("server/collaborator/payout-admin.ts"));
    expect(actions.map((a) => a.name).sort()).toEqual([
      "exportPayoutBatchAction",
      "payWithdrawalAction",
      "rejectWithdrawalAction",
      "revealPayeeAction",
    ]);
    for (const a of actions) {
      const first = a.body.split("\n").find((l) => /await /.test(l)) ?? "";
      expect(first, a.name).toMatch(/await assertAdmin\("referrals\.payout"\)/);
    }
    for (const name of ["revealPayeeAction", "payWithdrawalAction", "exportPayoutBatchAction"])
      expect(actions.find((a) => a.name === name)!.body, name).toMatch(/await assertReauth\(admin\.id,/);
  });

  it("quyền chi hoa hồng là thao tác nhạy cảm", async () => {
    const { SENSITIVE_ACTIONS } = await import("@/server/auth/rbac");
    expect(SENSITIVE_ACTIONS).toContain("referrals.payout");
  });

  it("file use server của phần ví chỉ export action (không lộ hàm nội bộ)", () => {
    for (const file of ["server/collaborator/payout.ts", "server/collaborator/payout-admin.ts"]) {
      const src = read(file);
      expect(src.startsWith('"use server"'), file).toBe(true);
      const names = [...src.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map((m) => m[1]!);
      for (const n of names) expect(n, file).toMatch(/Action$/);
    }
    for (const file of [
      "server/collaborator/payout-core.ts",
      "server/collaborator/payout-reveal.ts",
      "server/collaborator/payout-gate.ts",
      "server/collaborator/payout-data.ts",
      "server/collaborator/payout-admin-data.ts",
      "server/collaborator/notify.ts",
    ])
      expect(read(file).startsWith('import "server-only"'), file).toBe(true);
  });

  it("ghi 'Đã chi' từng mốc không đụng mốc đang nằm trong yêu cầu rút", () => {
    const admin = read("server/collaborator/admin.ts");
    expect(admin).toMatch(/if \(milestone\.withdrawalId\)/);
    expect(admin).toMatch(/paidAt: null, cancelledAt: null, withdrawalId: null/);
  });

  it("rút tiền đang bật thì nút 'Đã chi' cũ bị từ chối: chỉ chi theo yêu cầu rút (đủ điều kiện, thuế trên cả lần chi)", () => {
    const admin = read("server/collaborator/admin.ts");
    const body = admin.slice(admin.indexOf("export async function markPaidAction"));
    expect(body.indexOf('(await getSetting("payout")).enabled')).toBeGreaterThan(0);
    expect(body.indexOf('(await getSetting("payout")).enabled')).toBeLessThan(body.indexOf("updateMany"));
  });

  it("người không có quyền chi không nhận gợi ý ngân hàng + bốn số cuối", () => {
    expect(read("server/collaborator/payout-admin-data.ts")).toMatch(/payeeHint: canPay \? w\.payeeHint : null/);
    expect(read("app/admin/cong-tac-vien/page.tsx")).toMatch(/loadWithdrawalQueue\(canPay\)/);
  });

  it("cảnh báo đổi tài khoản nhận tiền gửi về email đăng nhập, không theo email liên hệ trong hồ sơ", () => {
    const notify = read("server/collaborator/notify.ts");
    expect(notify).toMatch(/decryptOptional\(user\.emailEnc\)/);
    expect(notify).toMatch(/login \? \{ toEmail: login \} : \{\}/);
  });

  it("hệ thống không tự xoá tài khoản không hoạt động khi còn hoa hồng chưa nhận hoặc yêu cầu rút đang chờ", () => {
    const maintenance = read("server/maintenance.ts");
    expect(maintenance).toMatch(/withdrawals: \{ none: \{ status: "PENDING" as const \} \}/);
    expect(maintenance).toMatch(/placements: \{ none: \{ milestones: \{ some: \{ paidAt: null, cancelledAt: null/);
  });

  it("xoá tài khoản, gỡ vai trò và rời chương trình đều xoá tài khoản nhận tiền", () => {
    expect(read("server/privacy/erase.ts")).toMatch(/collaboratorPayee\.deleteMany/);
    expect(read("server/privacy/erase.ts")).toMatch(/COLLABORATOR_PAYEE/);
    expect(read("server/account/role-reset.ts")).toMatch(/removePayee\(tx, userId, "admin"\)/);
    expect(read("server/collaborator/payout.ts")).toMatch(/removePayee\(tx, viewer\.id, "web"\)/);
  });
});
