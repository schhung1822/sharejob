import { describe, expect, it } from "vitest";
import { effectiveRank, hasReplacement, nextHeldRank, simulateOnboards, type RankCounts } from "@/lib/collaborator";
import { settingSchemas } from "@/server/settings";

const NOW = new Date("2026-12-25T00:00:00Z");
const ago = (d: number) => new Date(NOW.getTime() - d * 86_400_000);
const rules = settingSchemas.collaborator.parse({});

describe("giữ hạng cộng tác viên", () => {
  const opts = { graceDays: 30, guaranteeOpen: false, now: NOW };

  it("lên hạng ghi ngay và xoá mốc tụt hạng", () => {
    expect(nextHeldRank("VANG", { heldTier: "BAC", belowSince: ago(5) }, opts)).toEqual({
      heldTier: "VANG",
      belowSince: null,
    });
    expect(nextHeldRank("DONG", { heldTier: null, belowSince: null }, opts)).toEqual({
      heldTier: "DONG",
      belowSince: null,
    });
  });

  it("tụt hạng: bắt đầu đếm, đủ ngày mới hạ, còn người trong bảo hành thì chưa hạ", () => {
    const held = { heldTier: "VANG", belowSince: null };
    expect(nextHeldRank("DONG", held, opts)).toEqual({ heldTier: "VANG", belowSince: NOW });
    expect(nextHeldRank("DONG", { ...held, belowSince: ago(29) }, opts).heldTier).toBe("VANG");
    expect(nextHeldRank("DONG", { ...held, belowSince: ago(30) }, opts)).toEqual({
      heldTier: "DONG",
      belowSince: null,
    });
    expect(nextHeldRank("DONG", { ...held, belowSince: ago(45) }, { ...opts, guaranteeOpen: true }).heldTier).toBe(
      "VANG",
    );
  });

  it("đặt 0 ngày thì xuống hạng ngay, cả khi đọc lẫn khi ghi", () => {
    const held = { heldTier: "VANG", belowSince: null };
    expect(effectiveRank("DONG", held, 0, NOW)).toEqual({ tier: "DONG", heldUntil: null });
    expect(nextHeldRank("DONG", held, { ...opts, graceDays: 0 }).heldTier).toBe("DONG");
  });

  it("hạng áp dụng là hạng cao hơn, kèm ngày giữ tới", () => {
    expect(effectiveRank("DONG", { heldTier: "BAC", belowSince: ago(10) }, 30, NOW)).toEqual({
      tier: "BAC",
      heldUntil: new Date(NOW.getTime() + 20 * 86_400_000),
    });
    expect(effectiveRank("KIM_CUONG", { heldTier: "BAC", belowSince: null }, 30, NOW).tier).toBe("KIM_CUONG");
    expect(effectiveRank("BAC", { heldTier: "la", belowSince: null }, 30, NOW)).toEqual({
      tier: "BAC",
      heldUntil: null,
    });
    expect(effectiveRank("BAC", null, 30, NOW).tier).toBe("BAC");
  });
});

describe("mô phỏng thêm người đi làm", () => {
  it("người đi làm đã qua đủ các bước trước nên điểm cộng cả chuỗi", () => {
    const zero: RankCounts = { submitted: 0, qualified: 0, interviewed: 0, offered: 0, onboarded: 0, left: 0 };
    // 1 + 3 + 8 + 20 = 32 điểm, chưa tới ngưỡng Bạc 50
    expect(simulateOnboards(zero, rules)).toEqual({ score: 32, tier: "DONG" });
    expect(simulateOnboards(zero, rules, 2).tier).toBe("BAC");
  });
});

it("chỉ nhóm phí có bảo hành mới tìm người thay thế", () => {
  expect(["pro", "early", "worker", "technician"].map((p) => hasReplacement(p))).toEqual([true, true, false, false]);
  expect(hasReplacement("early", "intern")).toBe(false);
});
