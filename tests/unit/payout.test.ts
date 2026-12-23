import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_BANKS,
  REJECT_REASON_IDS,
  isHolderName,
  maskAccountNumber,
  nextPayoutDate,
  normalizeAccountNumber,
  normalizeHolder,
  parseBanks,
  parsePayoutDays,
  payWithdrawalSchema,
  payeeConsentText,
  payeeHint,
  payeeInputSchema,
  payoutBatchCsv,
  payoutDaysLabel,
  readPayee,
  rejectReasonLabel,
  rejectWithdrawalSchema,
  requestWithdrawalSchema,
  splitTax,
  transferMemo,
  walletView,
  withdrawBlock,
  type WalletMilestone,
  type WithdrawFacts,
} from "@/lib/payout";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const DAY = 86_400_000;

describe("tài khoản nhận tiền", () => {
  it("số tài khoản: 6 đến 19 chữ số, bỏ khoảng trắng, dấu chấm, gạch ngang", () => {
    expect(normalizeAccountNumber("0123 456 789")).toBe("0123456789");
    expect(normalizeAccountNumber("0123.456-789")).toBe("0123456789");
    expect(normalizeAccountNumber("000123")).toBe("000123");
    for (const bad of ["12345", "1".repeat(20), "0123abc789", "", "+84123456789", "0123/456789"])
      expect(normalizeAccountNumber(bad)).toBeNull();
  });

  it("tên chủ tài khoản: viết hoa, bỏ dấu, gộp khoảng trắng", () => {
    expect(normalizeHolder("  Nguyễn  Văn Đạt ")).toBe("NGUYEN VAN DAT");
    expect(normalizeHolder("trần thị ánh")).toBe("TRAN THI ANH");
    expect(isHolderName("Nguyễn Văn Đạt")).toBe(true);
    // Có số, ký hiệu, quá ngắn hoặc là số giấy tờ thì không phải tên
    for (const bad of ["A", "Nguyen Van 2", "CTY TNHH A&B", "012345678901", ""]) expect(isHolderName(bad)).toBe(false);
  });

  it("che số chỉ còn bốn số cuối; gợi ý lưu cùng yêu cầu rút không có phần đầu của số", () => {
    expect(maskAccountNumber("0123456789")).toBe("••••6789");
    const hint = payeeHint({ bank: "Vietcombank", number: "0123456789", holder: "NGUYEN VAN A" });
    expect(hint).toBe("Vietcombank ••••6789");
    expect(hint).not.toContain("012345");
    expect(hint).not.toContain("NGUYEN");
  });

  it("danh sách ngân hàng: bỏ dòng trống, trùng (không phân biệt hoa thường) và dòng quá dài", () => {
    expect(parseBanks("ACB\n\n acb \nMB  Bank\n" + "x".repeat(61))).toEqual(["ACB", "MB Bank"]);
    expect(parseBanks(DEFAULT_BANKS).length).toBeGreaterThanOrEqual(15);
    expect(parseBanks("")).toEqual([]);
  });

  it("đọc bản đã lưu: dữ liệu hỏng coi như chưa có tài khoản", () => {
    expect(readPayee(JSON.stringify({ bank: "ACB", number: "0123456789", holder: "NGUYEN VAN A" }))).toEqual({
      bank: "ACB",
      number: "0123456789",
      holder: "NGUYEN VAN A",
    });
    expect(readPayee(null)).toBeNull();
    expect(readPayee("không phải json")).toBeNull();
    expect(readPayee(JSON.stringify({ bank: "ACB", number: "12ab", holder: "A B" }))).toBeNull();
  });

  it("form: bắt buộc ngân hàng, số hợp lệ, tên hợp lệ và ô đồng ý ĐÃ TÍCH", () => {
    const ok = { bank: "ACB", number: "0123 456 789", holder: "Nguyễn Văn A", consent: true, consentHash: "h" };
    expect(payeeInputSchema.safeParse(ok).success).toBe(true);
    expect(payeeInputSchema.safeParse({ ...ok, consent: false }).success).toBe(false);
    expect(payeeInputSchema.safeParse({ ...ok, number: "123" }).success).toBe(false);
    expect(payeeInputSchema.safeParse({ ...ok, holder: "012345678901" }).success).toBe(false);
    expect(payeeInputSchema.safeParse({ ...ok, bank: "" }).success).toBe(false);
  });
});

describe("câu đồng ý lưu tài khoản nhận tiền", () => {
  const text = payeeConsentText("Công ty A");

  it("nêu đủ: của chính tôi, dữ liệu nào, mục đích, ai xem, ngân hàng nhận, 2FA + nhật ký, không quảng cáo / AI, cách xoá, phần vẫn giữ", () => {
    for (const part of [
      "của chính tôi",
      "Công ty A",
      "số tài khoản",
      "tên chủ tài khoản",
      "chuyển hoa hồng",
      "gửi cho ngân hàng",
      "xuất danh sách chi",
      "chưa rút được cho tới khi thêm lại",
      "pháp luật về kế toán và thuế",
      "mã xác thực 2 bước",
      "ghi nhật ký",
      "không gửi cho AI",
      "không dùng cho tin quảng cáo",
      "xoá được bất cứ lúc nào",
    ])
      expect(text).toContain(part);
  });

  it("mã băm được ghim: đổi chữ là đổi nội dung đồng ý (sửa Chính sách bảo mật, người dùng đồng ý lại)", () => {
    expect(sha(text)).toBe("0f3c871581867817482937130b24eab5332c6ab2ddc28ab1e845c2fb89c5e79d");
  });

  it("tên pháp nhân khác thì mã băm khác", () => {
    expect(sha(payeeConsentText("Công ty B"))).not.toBe(sha(text));
  });
});

describe("kỳ chi", () => {
  it("đọc ngày chi: chỉ nhận 1-28, bỏ trùng, xếp tăng dần", () => {
    expect(parsePayoutDays("25, 10")).toEqual([10, 25]);
    expect(parsePayoutDays("10;10 / 31, 0, 29, x")).toEqual([10]);
    expect(parsePayoutDays("")).toEqual([]);
  });

  it("ngày chi kế tiếp là ngày chi đầu tiên SAU hôm nay theo giờ Việt Nam", () => {
    const vn = (iso: string) => new Date(`${iso}+07:00`);
    expect(nextPayoutDate(vn("2026-12-05T09:00:00"), [10, 25])).toEqual(vn("2026-12-10T00:00:00"));
    // Gửi đúng ngày chi thì sang kỳ sau
    expect(nextPayoutDate(vn("2026-12-10T08:00:00"), [10, 25])).toEqual(vn("2026-12-25T00:00:00"));
    // Qua ngày chi cuối của tháng 12 thì sang tháng 1 năm sau
    expect(nextPayoutDate(vn("2026-12-26T08:00:00"), [10, 25])).toEqual(vn("2027-01-10T00:00:00"));
    // 00:30 ngày 10 giờ Việt Nam (theo UTC vẫn là ngày 9) đã tính là ngày 10
    expect(nextPayoutDate(vn("2026-12-10T00:30:00"), [10, 25])).toEqual(vn("2026-12-25T00:00:00"));
    expect(nextPayoutDate(vn("2026-12-05T09:00:00"), [])).toBeNull();
  });

  it("câu mô tả kỳ chi", () => {
    expect(payoutDaysLabel([10, 25])).toBe("ngày 10 và 25 hằng tháng");
    expect(payoutDaysLabel([])).toBe("trong vài ngày làm việc");
  });
});

describe("số dư và số rút được", () => {
  const now = new Date("2026-12-23T03:00:00Z");
  const start = new Date(now.getTime() - 40 * DAY);
  const m = (over: Partial<WalletMilestone> & { id: string; seq: number; day: number }): WalletMilestone => ({
    collectVnd: 10_000_000,
    payoutVnd: 1_000_000,
    collectedAt: null,
    paidAt: null,
    cancelledAt: null,
    withdrawalId: null,
    taxVnd: null,
    ...over,
  });

  it("chỉ mốc đã qua ngày VÀ doanh nghiệp đã trả mới khả dụng; mốc trong yêu cầu rút tính là 'đang rút'", () => {
    const view = walletView(
      [
        {
          startDate: start,
          milestones: [
            m({ id: "a", seq: 1, day: 0, collectedAt: now, payoutVnd: 3_000_000 }), // khả dụng
            m({ id: "b", seq: 2, day: 30, collectedAt: null, payoutVnd: 2_000_000 }), // chờ doanh nghiệp trả
            m({ id: "c", seq: 3, day: 60, collectedAt: now, payoutVnd: 1_000_000 }), // chưa tới ngày
          ],
        },
        {
          startDate: start,
          milestones: [
            m({ id: "d", seq: 1, day: 0, collectedAt: now, withdrawalId: "w1", payoutVnd: 4_000_000 }), // đang rút
            m({ id: "e", seq: 2, day: 30, collectedAt: now, paidAt: now, taxVnd: 500_000, payoutVnd: 5_000_000 }),
            m({ id: "f", seq: 3, day: 60, cancelledAt: now, payoutVnd: 9_000_000 }), // đã huỷ: không tính
          ],
        },
      ],
      now,
    );
    expect(view.available).toBe(3_000_000);
    expect(view.items).toEqual([{ id: "a", payoutVnd: 3_000_000 }]);
    expect(view.waiting).toBe(3_000_000);
    expect(view.requested).toBe(4_000_000);
    expect(view.paid).toBe(5_000_000);
    expect(view.taxPaid).toBe(500_000);
  });

  it("chia thuế của cả lần chi về từng mốc, tổng khớp từng đồng", () => {
    expect(splitTax(1_000_001, [3_000_000, 3_000_000, 4_000_000])).toEqual([300_000, 300_000, 400_001]);
    expect(splitTax(0, [1, 2])).toEqual([0, 0]);
    expect(splitTax(100, [])).toEqual([]);
    const parts = splitTax(777_777, [1_234_567, 7_654_321, 11]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(777_777);
  });
});

describe("điều kiện rút", () => {
  const ok: WithdrawFacts = {
    gateOpen: true,
    collaboratorActive: true,
    hasPayee: true,
    requireIdentity: true,
    hasIdentity: true,
    hasPending: false,
    availableVnd: 500_000,
    minVnd: 100_000,
  };

  it("đủ mọi điều kiện thì rút được", () => {
    expect(withdrawBlock(ok)).toBeNull();
  });

  it("trả đúng lý do đầu tiên theo thứ tự cố định", () => {
    expect(withdrawBlock({ ...ok, gateOpen: false, collaboratorActive: false })).toBe("closed");
    expect(withdrawBlock({ ...ok, collaboratorActive: false, hasPayee: false })).toBe("status");
    expect(withdrawBlock({ ...ok, hasPending: true, hasPayee: false })).toBe("pending");
    expect(withdrawBlock({ ...ok, hasPayee: false, hasIdentity: false })).toBe("payee");
    expect(withdrawBlock({ ...ok, hasIdentity: false })).toBe("identity");
    expect(withdrawBlock({ ...ok, availableVnd: 0 })).toBe("empty");
    expect(withdrawBlock({ ...ok, availableVnd: 99_999 })).toBe("min");
  });

  it("không bắt nhập danh tính khi cài đặt tắt", () => {
    expect(withdrawBlock({ ...ok, requireIdentity: false, hasIdentity: false })).toBeNull();
  });
});

describe("dữ liệu vào của các thao tác", () => {
  const id = "cm5abcdefghij0123456789";

  it("yêu cầu rút: số nguyên dương", () => {
    expect(requestWithdrawalSchema.safeParse({ expectedVnd: 1_500_000 }).success).toBe(true);
    for (const bad of [0, -1, 1.5, "1500000"])
      expect(requestWithdrawalSchema.safeParse({ expectedVnd: bad }).success).toBe(false);
  });

  it("mã giao dịch ngân hàng chỉ gồm chữ, số và vài dấu (không phải ô ghi chú tự do)", () => {
    expect(payWithdrawalSchema.safeParse({ withdrawalId: id, code: "123456", bankRef: "FT26357.ABC-01" }).success).toBe(
      true,
    );
    expect(payWithdrawalSchema.parse({ withdrawalId: id, code: "123456" }).bankRef).toBe("");
    expect(payWithdrawalSchema.safeParse({ withdrawalId: id, code: "123456", bankRef: "Nguyễn Văn A" }).success).toBe(
      false,
    );
    expect(payWithdrawalSchema.safeParse({ withdrawalId: id, code: "123456", bankRef: "x".repeat(41) }).success).toBe(
      false,
    );
  });

  it("lý do không chi phải nằm trong danh sách cố định và có nhãn tiếng Việt", () => {
    for (const reason of REJECT_REASON_IDS) {
      expect(rejectWithdrawalSchema.safeParse({ withdrawalId: id, reason }).success).toBe(true);
      expect(rejectReasonLabel(reason).length).toBeGreaterThan(5);
    }
    expect(rejectWithdrawalSchema.safeParse({ withdrawalId: id, reason: "tự viết" }).success).toBe(false);
    expect(rejectReasonLabel("tự viết")).toBe("");
    expect(rejectReasonLabel(null)).toBe("");
  });
});

describe("danh sách chi", () => {
  it("nội dung chuyển khoản không có tên người, chỉ mã yêu cầu rút gọn", () => {
    expect(transferMemo("cm5abcdefghij0123456789")).toBe("SHAREJOB HOA HONG 23456789");
  });

  it("CSV: có BOM, giữ số 0 đầu của số tài khoản, chặn công thức bảng tính", () => {
    const csv = payoutBatchCsv([
      {
        withdrawalId: "cm5abcdefghij0123456789",
        holder: "=HYPERLINK(1)",
        number: "0012345678",
        bank: 'A"CB',
        netVnd: 900_000,
      },
    ]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const [header, row] = csv.slice(1).trim().split("\r\n");
    expect(header).toContain("Số tài khoản");
    expect(row).toContain('"\t0012345678"');
    expect(row).toContain(`"'=HYPERLINK(1)"`);
    expect(row).toContain('"A""CB"');
    expect(row).toContain('"900000"');
    expect(row).toContain("SHAREJOB HOA HONG 23456789");
  });
});
