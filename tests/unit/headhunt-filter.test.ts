import { describe, expect, it } from "vitest";
import {
  filterMarket,
  followQuery,
  hasFollowable,
  isFiltering,
  meetsCriteria,
  parseMarketFilter,
  type MarketJob,
} from "@/lib/headhunt-filter";

const job = (o: Partial<MarketJob>): MarketJob => ({
  title: "Kỹ sư phần mềm",
  company: "Công ty A",
  fieldSlug: "it",
  provinceSlugs: ["ha-noi"],
  commissionVnd: 10_000_000,
  salaryMin: 15,
  salaryMax: 25,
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
      luong: "12",
      han: "-7",
      "sap-xep": "lung-tung",
    });
    expect(f).toEqual({
      q: "kế toán",
      field: "",
      province: "ha-noi",
      minCommission: 0,
      minSalary: 0,
      deadlineDays: 0,
      sort: "moi",
    });
    expect(parseMarketFilter({ luong: "20", han: "14" })).toMatchObject({ minSalary: 20, deadlineDays: 14 });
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

  it("lương xét theo mức cao nhất tin nêu; tin thoả thuận không khớp khi đã đặt mức lương", () => {
    const top25 = job({});
    const only12 = job({ salaryMin: 12, salaryMax: null });
    const negotiable = job({ salaryMin: null, salaryMax: null });
    expect(filterMarket([top25, only12, negotiable], { ...none, minSalary: 20 })).toEqual([top25]);
    expect(filterMarket([top25, only12, negotiable], none)).toHaveLength(3);
  });

  it("hạn nộp: chỉ giữ việc có hạn trong số ngày đã chọn, việc không ghi hạn bị bỏ", () => {
    const now = new Date("2026-12-20T00:00:00Z");
    const soon = job({ deadline: new Date("2026-12-25T00:00:00Z") });
    const later = job({ deadline: new Date("2027-01-15T00:00:00Z") });
    const open = job({ deadline: null });
    expect(filterMarket([soon, later, open], { ...none, deadlineDays: 7 }, now)).toEqual([soon]);
    expect(filterMarket([soon, later, open], { ...none, deadlineDays: 30 }, now)).toEqual([soon, later]);
  });

  it("tiêu chí theo dõi dùng chung điều kiện với bộ lọc: nhiều ngành, nhiều nơi", () => {
    const c = { fields: ["it", "ke-toan"], provinces: ["da-nang", "ha-noi"], minCommission: 10, minSalary: 0 };
    expect(meetsCriteria(job({}), c)).toBe(true);
    expect(meetsCriteria(job({ fieldSlug: "ban-hang" }), c)).toBe(false);
    expect(meetsCriteria(job({ provinceSlugs: ["hue"] }), c)).toBe(false);
    expect(meetsCriteria(job({ provinceSlugs: [] }), c)).toBe(true);
    expect(meetsCriteria(job({ commissionVnd: 9_000_000 }), c)).toBe(false);
  });

  it("link Theo dõi bộ lọc này chỉ mang ngành, nơi, hoa hồng và lương (không mang từ khoá hay hạn nộp)", () => {
    const f = parseMarketFilter({ q: "kế toán", nganh: "it", tinh: "ha-noi", "hoa-hong": "10", luong: "20", han: "7" });
    expect(followQuery(f)).toBe("nganh=it&tinh=ha-noi&hoa-hong=10&luong=20");
    expect(hasFollowable(f)).toBe(true);
    expect(hasFollowable(parseMarketFilter({ q: "kế toán", han: "7" }))).toBe(false);
  });
});
