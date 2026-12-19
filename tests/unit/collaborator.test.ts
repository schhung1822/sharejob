import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildMilestones,
  buildReferralConsent,
  collaboratorTermsText,
  commissionVnd,
  computeScore,
  EMPTY_COUNTS,
  furthestStage,
  joinInputSchema,
  milestonesToCancel,
  nextTierGap,
  payoutState,
  rateFor,
  suggestedFeeMillion,
  tierFor,
  walletTotals,
  withholdingVnd,
  type MilestoneRow,
  type RankCounts,
} from "@/lib/collaborator";
import { buildFeeSchedule } from "@/lib/fee-schedule";
import { settingSchemas } from "@/server/settings";

const rules = settingSchemas.collaborator.parse({});
const partner = settingSchemas.partner.parse({});
const counts = (c: Partial<RankCounts>): RankCounts => ({ ...EMPTY_COUNTS, ...c });
const plan = (id: string) => buildFeeSchedule(partner).find((p) => p.id === id)!;
const DAY = 86_400_000;
const START = new Date("2026-10-01T00:00:00+07:00");
const after = (days: number) => new Date(START.getTime() + days * DAY);
const rows = (feeVnd: number, ratePct: number, planId = "pro"): MilestoneRow[] =>
  buildMilestones(plan(planId), feeVnd, ratePct).map((m) => ({
    ...m,
    collectedAt: null,
    paidAt: null,
    cancelledAt: null,
  }));

describe("điểm và hạng cộng tác viên (ví dụ mẫu trong đặc tả)", () => {
  it("G-01: điểm phễu 138, hệ số chất lượng khoảng 1,036, cộng điểm mạng lưới thì lên Vàng", () => {
    const c = counts({ submitted: 40, qualified: 30, interviewed: 12, offered: 4, onboarded: 2 });
    const s = computeScore(c, rules, 13.5);
    expect(s.funnel).toBe(138);
    expect(s.q).toBeCloseTo(1.0357, 4);
    expect(s.personal).toBeCloseTo(142.93, 2);
    expect(s.total).toBeCloseTo(156.43, 2);
    expect(tierFor(s.total, c, rules)).toBe("VANG");
    // Chương trình chưa mở mạng lưới: nơi gọi không truyền điểm mạng lưới
    expect(tierFor(computeScore(c, rules).total, c, rules)).toBe("BAC");
  });

  it("G-02: hồ sơ kém chất lượng bị chặn hệ số ở 0,6", () => {
    const c = counts({ submitted: 100, qualified: 30, interviewed: 6, offered: 1 });
    const s = computeScore(c, rules);
    expect(s.funnel).toBe(56);
    expect(s.q).toBe(0.6);
    expect(s.total).toBeCloseTo(33.6, 5);
    expect(tierFor(s.total, c, rules)).toBe("DONG");
  });

  it("G-03: chưa đủ 10 hồ sơ thì hệ số chất lượng là 1", () => {
    expect(computeScore(counts({ submitted: 9, qualified: 1 }), rules).q).toBe(1);
  });

  it("G-04: điểm mạng lưới không vượt điểm cá nhân", () => {
    const s = computeScore(counts({ submitted: 5, qualified: 5 }), rules, 500);
    expect(s.network).toBe(s.personal);
    expect(s.total).toBe(s.personal * 2);
  });

  it("nghỉ trong bảo hành bị trừ điểm, không xuống dưới 0", () => {
    expect(computeScore(counts({ qualified: 3, left: 5 }), rules).funnel).toBe(0);
  });

  it("đủ điểm nhưng thiếu kết quả tối thiểu thì chưa lên hạng; báo còn thiếu gì", () => {
    const c = counts({ submitted: 5, qualified: 200 });
    expect(tierFor(200, c, rules)).toBe("DONG");
    expect(nextTierGap(200, c, rules)).toEqual({ tier: "BAC", points: 0, offers: 1, onboards: 0 });
    const top = counts({ offered: 20, onboarded: 12 });
    expect(nextTierGap(900, top, rules)).toBeNull();
  });

  it("tỉ lệ hoa hồng theo hạng lấy từ Cài đặt", () => {
    expect(["DONG", "BAC", "VANG", "BACH_KIM", "KIM_CUONG"].map((t) => rateFor(t as "DONG", partner))).toEqual([
      35, 40, 45, 52, 60,
    ]);
  });

  it("hồ sơ chỉ tiến lên bước xa nhất từng đạt", () => {
    expect(furthestStage("INTERVIEW", "REJECTED")).toBe("INTERVIEW");
    expect(furthestStage("SUBMITTED", "OFFERED")).toBe("OFFERED");
    expect(furthestStage("OFFERED", "VIEWED")).toBe("OFFERED");
  });
});

describe("hoa hồng và mốc chi", () => {
  it("G-05, G-06: phí 60 triệu hạng Vàng = 27 triệu; thu 24/18/18, chi 13,5/0/13,5", () => {
    expect(commissionVnd(60_000_000, 45)).toBe(27_000_000);
    const m = buildMilestones(plan("pro"), 60_000_000, 45);
    expect(m.map((x) => x.collectVnd)).toEqual([24_000_000, 18_000_000, 18_000_000]);
    expect(m.map((x) => x.payoutVnd)).toEqual([13_500_000, 0, 13_500_000]);
    expect(m.map((x) => x.day)).toEqual([0, 30, 60]);
  });

  it("G-08: phí 45 triệu hạng Vàng = 20,25 triệu", () => {
    expect(commissionVnd(45_000_000, 45)).toBe(20_250_000);
  });

  it("chia lẻ vẫn khớp từng đồng", () => {
    for (const p of buildFeeSchedule(partner)) {
      const m = buildMilestones(p, 12_345_679, 35);
      expect(m.reduce((s, x) => s + x.collectVnd, 0)).toBe(12_345_679);
      expect(m.reduce((s, x) => s + x.payoutVnd, 0)).toBe(commissionVnd(12_345_679, 35));
    }
  });

  it("chỉ khả dụng khi đã qua mốc VÀ doanh nghiệp đã trả mọi đợt tới mốc đó", () => {
    const m = rows(60_000_000, 45);
    expect(payoutState(m[0]!, m, START, after(0))).toEqual({ state: "waiting", waitingFor: "client" });
    m[0]!.collectedAt = after(1);
    expect(payoutState(m[0]!, m, START, after(1)).state).toBe("available");
    // đợt cuối: chưa tới ngày 60 thì chờ ngày dù đã thu hết
    m[1]!.collectedAt = m[2]!.collectedAt = after(30);
    expect(payoutState(m[2]!, m, START, after(59))).toEqual({ state: "waiting", waitingFor: "day" });
    expect(payoutState(m[2]!, m, START, after(60)).state).toBe("available");
    // thiếu đợt thu ở giữa thì đợt cuối vẫn chờ
    m[1]!.collectedAt = null;
    expect(payoutState(m[2]!, m, START, after(60))).toEqual({ state: "waiting", waitingFor: "client" });
  });

  it("G-07: nghỉ ngày 40 huỷ mốc ngày 60, khoản đã chi không thu hồi", () => {
    const m = rows(60_000_000, 45);
    m[0]!.paidAt = after(2);
    expect(milestonesToCancel(m, START, after(40))).toEqual([3]);
    m[2]!.collectedAt = after(35);
    expect(milestonesToCancel(m, START, after(40))).toEqual([3]);
    expect(milestonesToCancel(m, START, after(10))).toEqual([2, 3]);
  });

  it("ví cộng đúng ba trạng thái, bỏ khoản đã huỷ", () => {
    const m = rows(60_000_000, 45);
    m[0]!.collectedAt = m[0]!.paidAt = after(1);
    const before = walletTotals([{ startDate: START, milestones: m }], after(5));
    expect(before).toEqual({ waiting: 13_500_000, available: 0, paid: 13_500_000 });
    m[2]!.cancelledAt = after(5);
    expect(walletTotals([{ startDate: START, milestones: m }], after(70)).waiting).toBe(0);
  });

  it("khấu trừ thuế từ ngưỡng 5 triệu", () => {
    expect(withholdingVnd(4_999_999, rules)).toBe(0);
    expect(withholdingVnd(5_000_000, rules)).toBe(500_000);
  });

  it("phí gợi ý theo nhóm và lương của tin", () => {
    expect(suggestedFeeMillion("pro", { min: 16, max: 18 }, partner)).toBe(30);
    expect(suggestedFeeMillion("pro", { min: null, max: null }, partner)).toBe(partner.proFeeMinMillion);
    expect(suggestedFeeMillion("early", { min: 8, max: 10 }, partner)).toBe(partner.earlyFeeMinMillion);
    expect(suggestedFeeMillion("technician", { min: 10, max: 14 }, partner)).toBe(9);
  });
});

describe("đăng ký và câu đồng ý", () => {
  const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

  it("câu đồng ý giữ nguyên - đổi chữ phải sửa test này và Chính sách bảo mật", () => {
    expect(sha(collaboratorTermsText("A"))).toMatchInlineSnapshot(`"53124732151294ad"`);
    expect(sha(buildReferralConsent({ collaboratorName: "A", company: "B" }))).toMatchInlineSnapshot(
      `"0d850b4c7e1e017c"`,
    );
  });

  it("tên hiển thị chặn đường dẫn, email, số điện thoại, số giấy tờ", () => {
    const parse = (displayName: string) =>
      joinInputSchema.safeParse({ displayName, accept: true, termsText: "" }).success;
    expect(parse("Nguyễn Văn A")).toBe(true);
    expect(parse("Lan 90")).toBe(true);
    for (const bad of ["A", "lan@vidu.vn", "vidu.com", "Gọi 0912 345 678", "079099001234", "<b>Lan</b>"])
      expect(parse(bad), bad).toBe(false);
  });

  it("phải tích ô đồng ý", () => {
    expect(joinInputSchema.safeParse({ displayName: "Lan", accept: false, termsText: "" }).success).toBe(false);
  });
});
