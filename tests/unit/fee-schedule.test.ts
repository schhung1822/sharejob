import { describe, expect, it } from "vitest";
import {
  buildFeeSchedule,
  scheduleDays,
  collectSummary,
  exampleAmounts,
  MAX_DAY,
  salaryForFee,
  type FeeScheduleSettings,
} from "@/lib/fee-schedule";
import { settingSchemas } from "@/server/settings";

const defaults = settingSchemas.partner.parse({});
const plan = (s: FeeScheduleSettings, id: string) => buildFeeSchedule(s).find((p) => p.id === id)!;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("bảng mốc thu phí và chi hoa hồng", () => {
  it("mặc định: chuyên viên thu 40/30/30 ở ngày đi làm, 30, 60; chi hoa hồng 50/50", () => {
    const pro = plan(defaults, "pro");
    expect(pro.rows.map((r) => r.when)).toEqual(["Ngày đi làm", "Ngày 30", "Ngày 60 (hết bảo hành)"]);
    expect(pro.rows.map((r) => r.collectPct)).toEqual([40, 30, 30]);
    expect(pro.rows.map((r) => r.payoutPct)).toEqual([50, 0, 50]);
    expect(collectSummary(pro)).toBe("3 đợt: 40% khi đi làm, 30% ngày 30, 30% ngày 60");
  });

  it("bảng chung: mỗi mốc ngày là một cột, không trùng, mốc lạ thêm cột đúng thứ tự", () => {
    expect(scheduleDays(buildFeeSchedule(defaults))).toEqual([0, 30, 60]);
    expect(scheduleDays(buildFeeSchedule({ ...defaults, earlyGuaranteeDays: 45 }))).toEqual([0, 30, 45, 60]);
  });

  it("mọi gói: tổng thu = 100%, tổng chi hoa hồng = 100%, không mốc nào sau ngày 60", () => {
    for (const p of buildFeeSchedule(defaults)) {
      expect(sum(p.rows.map((r) => r.collectPct)), p.id).toBe(100);
      expect(sum(p.rows.map((r) => r.payoutPct)), p.id).toBe(100);
      for (const r of p.rows) {
        const day = /(\d+)/.exec(r.when)?.[1];
        if (day) expect(Number(day), `${p.id}: ${r.when}`).toBeLessThanOrEqual(MAX_DAY);
      }
    }
  });

  it("mới tốt nghiệp thu 50/50 ở ngày đi làm và ngày 30; khu công nghiệp thu theo mốc, chi theo từng mốc", () => {
    expect(plan(defaults, "early").rows.map((r) => [r.when, r.collectPct, r.payoutPct])).toEqual([
      ["Ngày đi làm", 50, 50],
      ["Ngày 30 (hết bảo hành)", 50, 50],
    ]);
    const worker = plan(defaults, "worker");
    expect(worker.rows.map((r) => r.when)).toEqual(["Đủ 30 ngày công", "Đủ 60 ngày công"]);
    // khu công nghiệp: hoa hồng chi đúng phần phí của mốc đã thu
    for (const id of ["worker", "technician"]) {
      for (const r of plan(defaults, id).rows) expect(r.payoutPct, id).toBe(r.collectPct);
    }
    expect(plan(defaults, "technician").rows.at(-1)!.when).toBe(`Ngày ${MAX_DAY}`);
  });

  it("đổi tỉ lệ trong cài đặt thì bảng đổi theo, đợt cuối luôn là phần còn lại", () => {
    const pro = plan(
      { ...defaults, proInstallment1Pct: 50, proInstallment2Pct: 20, commissionFirstPayoutPct: 40 },
      "pro",
    );
    expect(pro.rows.map((r) => r.collectPct)).toEqual([50, 20, 30]);
    expect(pro.rows.map((r) => r.payoutPct)).toEqual([40, 0, 60]);
  });

  it("số nhập sai không làm bảng vượt 100%: hai đợt đầu quá 100 thì đợt 2 bị kẹp, đợt 3 = 0", () => {
    const pro = plan({ ...defaults, proInstallment1Pct: 80, proInstallment2Pct: 70 }, "pro");
    expect(pro.rows.map((r) => r.collectPct)).toEqual([80, 20, 0]);
  });

  it("bảo hành quá 60 ngày bị kẹp ở 60; bảo hành 0 ngày gộp mọi đợt vào ngày đi làm", () => {
    expect(plan({ ...defaults, proGuaranteeDays: 90 }, "pro").rows.at(-1)!.when).toBe("Ngày 60 (hết bảo hành)");
    const none = plan({ ...defaults, proGuaranteeDays: 0 }, "pro");
    expect(none.rows).toHaveLength(1);
    expect(none.rows[0]).toMatchObject({ when: "Ngày đi làm", collectPct: 100, payoutPct: 100 });
  });
});

describe("ví dụ phí và lương", () => {
  it("phí 30 triệu ứng với lương khoảng 17 triệu (trung bình 1,75 tháng lương)", () => {
    expect(salaryForFee(30, defaults.proFeeMonthsMin, defaults.proFeeMonthsMax)).toBe(17);
  });

  it("không tính được khi công thức hoặc phí không hợp lệ", () => {
    expect(salaryForFee(30, 0, 0)).toBeNull();
    expect(salaryForFee(0, 1.5, 2)).toBeNull();
  });

  it("phí 30 triệu, hạng Vàng 45%: thu 12/9/9, hoa hồng 13,5 chi 6,75 + 6,75", () => {
    const pro = plan(defaults, "pro");
    const a = exampleAmounts(pro, { feeMillion: 30, salaryMillion: 17, rankName: "Vàng", ratePct: 45 });
    expect(a.commission).toBeCloseTo(13.5);
    expect(a.rows.map((r) => r.collect)).toEqual([12, 9, 9]);
    expect(a.rows.map((r) => r.payout)).toEqual([6.75, 0, 6.75]);
  });
});
