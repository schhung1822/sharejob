/**
 * Bảng mốc thu phí (doanh nghiệp trả) và mốc chi hoa hồng (cộng tác viên nhận) của dịch vụ tuyển hộ.
 * MỘT nguồn dữ liệu cho cả hai trang /nha-tuyen-dung và /cong-tac-vien: tỉ lệ lấy từ Admin › Cài đặt › Phí và hoa hồng,
 * hai trang chỉ vẽ lại, không tự viết số. Là mức dự kiến, dịch vụ chưa mở, chưa tính tiền thật.
 *
 * Quy tắc cứng: không có mốc thu hay chi nào sau ngày thứ 60 kể từ ngày ứng viên đi làm (`MAX_DAY`).
 * Hoa hồng chỉ chi sau khi doanh nghiệp đã trả phí của mốc tương ứng.
 */

/** Mốc muộn nhất được phép, tính từ ngày ứng viên đi làm. */
export const MAX_DAY = 60;

export type FeeScheduleSettings = {
  proGuaranteeDays: number;
  earlyGuaranteeDays: number;
  /** % phí thu ở đợt 1 và đợt 2 của gói chuyên viên, quản lý; đợt 3 là phần còn lại */
  proInstallment1Pct: number;
  proInstallment2Pct: number;
  /** % phí thu khi đi làm của mới tốt nghiệp; phần còn lại thu khi hết bảo hành */
  earlyInstallment1Pct: number;
  /** % phí thu ở mốc 30 ngày công của lao động phổ thông; phần còn lại ở mốc 60 ngày công */
  workerInstallment1Pct: number;
  /** % phí thu khi đi làm của kỹ thuật viên; phần còn lại ở ngày thứ 60 */
  technicianInstallment1Pct: number;
  /** % hoa hồng chi ở đợt 1 (gói chuyên viên, mới tốt nghiệp); phần còn lại chi khi hết bảo hành */
  commissionFirstPayoutPct: number;
};

export type ScheduleRow = {
  /** Tên mốc, vd "Ngày đi làm", "Ngày 60 (hết bảo hành)" */
  when: string;
  /** Cách nói ngắn dùng trong câu tóm tắt, vd "khi đi làm", "ngày 30" */
  short: string;
  /** Số ngày kể từ ngày đi làm (mốc "đủ N ngày công" tính là N), không bao giờ quá `MAX_DAY` */
  day: number;
  /** Điều kiện kèm theo của mốc */
  note?: string;
  /** % phí doanh nghiệp trả ở mốc này */
  collectPct: number;
  /** % hoa hồng cộng tác viên nhận ở mốc này (0 = không chi ở mốc này) */
  payoutPct: number;
};

export type PlanId = "pro" | "early" | "worker" | "technician";

export type SchedulePlan = {
  id: PlanId;
  name: string;
  /** Một dòng nói về bảo hành */
  guarantee: string;
  rows: ScheduleRow[];
  footnote?: string;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const rest = (...parts: number[]) => Math.max(0, 100 - parts.reduce((a, b) => a + b, 0));

type Point = { day: number; collect: number; payout: number; note?: string };

/** Gộp các mốc trùng ngày (bảo hành rất ngắn) và đặt tên mốc theo ngày. */
function rowsFromPoints(points: Point[], finalDay: number): ScheduleRow[] {
  const merged: Point[] = [];
  for (const p of points) {
    const last = merged[merged.length - 1];
    if (last && last.day === p.day) {
      last.collect += p.collect;
      last.payout += p.payout;
      last.note = p.note ?? last.note;
    } else {
      merged.push({ ...p });
    }
  }
  return merged.map((p) => ({
    when: p.day === 0 ? "Ngày đi làm" : p.day === finalDay ? `Ngày ${p.day} (hết bảo hành)` : `Ngày ${p.day}`,
    short: p.day === 0 ? "khi đi làm" : `ngày ${p.day}`,
    day: p.day,
    ...(p.note ? { note: p.note } : {}),
    collectPct: p.collect,
    payoutPct: p.payout,
  }));
}

const PAYOUT_FIRST = "Hoa hồng chi sau khi doanh nghiệp trả đợt này";
const PAYOUT_LAST = "Hoa hồng chi khi ứng viên còn đang làm và doanh nghiệp đã trả đủ phí";
const PAYOUT_PER_MILESTONE = "Hoa hồng chi theo từng mốc doanh nghiệp đã trả";

export function buildFeeSchedule(s: FeeScheduleSettings): SchedulePlan[] {
  const first = clamp(s.commissionFirstPayoutPct, 0, 100);

  // Chuyên viên, quản lý: thu 3 đợt (đi làm / giữa bảo hành / hết bảo hành), chi hoa hồng 2 đợt
  const proEnd = clamp(Math.round(s.proGuaranteeDays), 0, MAX_DAY);
  const p1 = clamp(s.proInstallment1Pct, 0, 100);
  const p2 = clamp(s.proInstallment2Pct, 0, 100 - p1);
  const pro = rowsFromPoints(
    [
      { day: 0, collect: p1, payout: first, note: PAYOUT_FIRST },
      { day: Math.round(proEnd / 2), collect: p2, payout: 0 },
      { day: proEnd, collect: rest(p1, p2), payout: 100 - first, note: PAYOUT_LAST },
    ],
    proEnd,
  );

  // Thực tập, mới tốt nghiệp: thu 2 đợt, chi 2 đợt (thực tập sinh không bảo hành nên thu và chi một lần)
  const earlyEnd = clamp(Math.round(s.earlyGuaranteeDays), 0, MAX_DAY);
  const e1 = clamp(s.earlyInstallment1Pct, 0, 100);
  const early = rowsFromPoints(
    [
      { day: 0, collect: e1, payout: first, note: PAYOUT_FIRST },
      { day: earlyEnd, collect: rest(e1), payout: 100 - first, note: PAYOUT_LAST },
    ],
    earlyEnd,
  );

  // Khu công nghiệp: thu và chi theo mốc, mốc cuối ở ngày thứ 60
  const w1 = clamp(s.workerInstallment1Pct, 0, 100);
  const t1 = clamp(s.technicianInstallment1Pct, 0, 100);

  return [
    {
      id: "pro",
      name: "Chuyên viên và quản lý",
      guarantee: proEnd > 0 ? `Bảo hành ${proEnd} ngày` : "Không bảo hành",
      rows: pro,
    },
    {
      id: "early",
      name: "Thực tập và mới tốt nghiệp",
      guarantee: earlyEnd > 0 ? `Mới tốt nghiệp: bảo hành ${earlyEnd} ngày` : "Không bảo hành",
      rows: early,
      footnote: "Thực tập sinh không có bảo hành: doanh nghiệp trả một lần khi đi làm, hoa hồng chi một lần sau đó.",
    },
    {
      id: "worker",
      name: "Lao động phổ thông khu công nghiệp",
      guarantee: "Không có bảo hành riêng: phí tính theo mốc ngày công",
      rows: [
        {
          when: "Đủ 30 ngày công",
          short: "khi đủ 30 ngày công",
          day: 30,
          note: PAYOUT_PER_MILESTONE,
          collectPct: w1,
          payoutPct: w1,
        },
        {
          when: "Đủ 60 ngày công",
          short: "khi đủ 60 ngày công",
          day: MAX_DAY,
          collectPct: rest(w1),
          payoutPct: rest(w1),
        },
      ],
    },
    {
      id: "technician",
      name: "Kỹ thuật viên khu công nghiệp",
      guarantee: `Không có bảo hành riêng: mốc cuối ở ngày thứ ${MAX_DAY}`,
      rows: [
        { when: "Ngày đi làm", short: "khi đi làm", day: 0, note: PAYOUT_PER_MILESTONE, collectPct: t1, payoutPct: t1 },
        {
          when: `Ngày ${MAX_DAY}`,
          short: `ngày ${MAX_DAY}`,
          day: MAX_DAY,
          collectPct: rest(t1),
          payoutPct: rest(t1),
        },
      ],
    },
  ];
}

/** Các mốc ngày xuất hiện ở ít nhất một gói, tăng dần: mỗi mốc là một cột của bảng chung. */
export function scheduleDays(plans: readonly SchedulePlan[]): number[] {
  return [...new Set(plans.flatMap((p) => p.rows.map((r) => r.day)))].sort((a, b) => a - b);
}

/** Câu tóm tắt cách thu của một gói, vd "3 đợt: 40% khi đi làm, 30% ngày 30, 30% ngày 60". */
export function collectSummary(plan: SchedulePlan): string {
  const rows = plan.rows.filter((r) => r.collectPct > 0);
  if (rows.length === 1) return `1 đợt: ${rows[0]!.collectPct}% ${rows[0]!.short}`;
  return `${rows.length} đợt: ${rows.map((r) => `${r.collectPct}% ${r.short}`).join(", ")}`;
}

/**
 * Lương tháng ứng với một mức phí của gói chuyên viên, quản lý: phí chia cho số tháng lương trung bình của khoảng
 * phí (vd phí 30 triệu, 1,5 - 2 tháng lương → trung bình 1,75 → lương khoảng 17 triệu). Làm tròn đến triệu.
 */
export function salaryForFee(feeMillion: number, monthsMin: number, monthsMax: number): number | null {
  const avg = (monthsMin + monthsMax) / 2;
  if (!(avg > 0) || !(feeMillion > 0)) return null;
  return Math.round(feeMillion / avg);
}

export type ScheduleExample = {
  feeMillion: number;
  /** Lương tháng tương ứng, làm tròn */
  salaryMillion: number | null;
  rankName: string;
  /** % hoa hồng của hạng */
  ratePct: number;
};

/** Số tiền (triệu) ở từng mốc của một gói với ví dụ đã cho. */
export function exampleAmounts(plan: SchedulePlan, ex: ScheduleExample) {
  const commission = (ex.feeMillion * ex.ratePct) / 100;
  return {
    commission,
    rows: plan.rows.map((r) => ({
      collect: (ex.feeMillion * r.collectPct) / 100,
      payout: (commission * r.payoutPct) / 100,
    })),
  };
}
