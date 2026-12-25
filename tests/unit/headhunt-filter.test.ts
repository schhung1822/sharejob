import { describe, expect, it } from "vitest";
import { filterMarket, isFiltering, parseMarketFilter, type MarketJob } from "@/lib/headhunt-filter";

const job = (o: Partial<MarketJob>): MarketJob => ({
  title: "Kỹ sư phần mềm",
  company: "Công ty A",
  fieldSlug: "it",
  provinceSlugs: ["ha-noi"],
  commissionVnd: 10_000_000,
  openedAt: new Date("2026-12-01"),
  deadline: null,
  replacement: false,
  ...o,
});
const none = parseMarketFilter({});

describe("lọc việc tuyển hộ", () => {
  it("tham số lạ trên URL bị bỏ qua", () => {
    const f = parseMarketFilter({
      q: ["  kế toán ", "x"],
      nganh: "../etc",
      tinh: "ha-noi",
      "hoa-hong": "7",
      "sap-xep": "lung-tung",
    });
    expect(f).toEqual({ q: "kế toán", field: "", province: "ha-noi", minCommission: 0, sort: "moi" });
    expect(isFiltering(f)).toBe(true);
    expect(isFiltering(parseMarketFilter({ "sap-xep": "han" }))).toBe(false);
  });

  it("tìm không phân biệt dấu trong tên việc và công ty", () => {
    const jobs = [job({}), job({ title: "Kế toán trưởng", company: "Bình Minh" })];
    expect(filterMarket(jobs, { ...none, q: "ke toan binh" })).toEqual([jobs[1]]);
  });

  it("tin toàn quốc khớp mọi tỉnh; hoa hồng đúng ngưỡng vẫn được giữ", () => {
    const jobs = [job({ provinceSlugs: [] }), job({ provinceSlugs: ["da-nang"] }), job({ commissionVnd: 9_999_999 })];
    expect(filterMarket(jobs, { ...none, province: "ha-noi", minCommission: 10 })).toEqual([jobs[0]]);
  });

  it("việc cần người thay thế luôn đứng đầu, sau đó mới theo cách sắp xếp", () => {
    const old = job({ openedAt: new Date("2026-11-01"), commissionVnd: 1, replacement: true });
    const rich = job({ commissionVnd: 30_000_000 });
    const soon = job({ deadline: new Date("2026-12-28") });
    expect(filterMarket([soon, rich, old], { ...none, sort: "hoa-hong" })).toEqual([old, rich, soon]);
    expect(filterMarket([rich, soon, old], { ...none, sort: "han" })).toEqual([old, soon, rich]);
  });
});
