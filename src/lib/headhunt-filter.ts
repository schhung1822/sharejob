import { foldVi } from "@/lib/utils";

/**
 * Lọc và sắp xếp chợ việc của cộng tác viên (kênh Tuyển hộ và kênh Chia sẻ link). Phần thuần, bộ lọc nằm hết trên URL.
 * Điều kiện về ngành, nơi làm việc, hoa hồng và lương (`meetsCriteria`) dùng chung với tiêu chí theo dõi việc
 * (src/lib/job-alert.ts) để danh sách đang lọc và việc được báo luôn khớp nhau.
 */

export const COMMISSION_STEPS = [5, 10, 20, 30] as const;
/** Mức lương tối thiểu để lọc (triệu đồng/tháng) */
export const SALARY_STEPS = [10, 15, 20, 30, 50] as const;
/** Hạn nộp trong vòng bao nhiêu ngày */
export const DEADLINE_STEPS = [7, 14, 30] as const;
export const MARKET_SORTS = [
  { key: "moi", label: "Mới mở trước" },
  { key: "hoa-hong", label: "Hoa hồng cao trước" },
  { key: "han", label: "Sắp hết hạn trước" },
] as const;
export type MarketSort = (typeof MARKET_SORTS)[number]["key"];

export type MarketFilter = {
  q: string;
  field: string;
  province: string;
  /** Hoa hồng dự kiến tối thiểu (triệu); 0 = không lọc */
  minCommission: number;
  /** Lương tối thiểu (triệu/tháng); 0 = không lọc */
  minSalary: number;
  /** Chỉ việc có hạn nộp trong số ngày này; 0 = không lọc */
  deadlineDays: number;
  sort: MarketSort;
};

export const MARKET_PARAMS = {
  q: "q",
  field: "nganh",
  province: "tinh",
  minCommission: "hoa-hong",
  minSalary: "luong",
  deadlineDays: "han",
  sort: "sap-xep",
} as const;

type SearchParams = Record<string, string | string[] | undefined>;

const first = (sp: SearchParams, name: string) => {
  const v = sp[name];
  return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
};
export const isSlug = (v: string) => /^[a-z0-9-]{1,80}$/.test(v);
/** Số nằm trong danh sách mức cho phép, còn lại là 0 (không lọc). */
export const stepOf = (steps: readonly number[], raw: string | number): number => {
  const n = Number(raw);
  return steps.includes(n) ? n : 0;
};

export function parseMarketFilter(sp: SearchParams): MarketFilter {
  const slug = (v: string) => (isSlug(v) ? v : "");
  const sort = first(sp, MARKET_PARAMS.sort);
  return {
    q: first(sp, MARKET_PARAMS.q).slice(0, 80),
    field: slug(first(sp, MARKET_PARAMS.field)),
    province: slug(first(sp, MARKET_PARAMS.province)),
    minCommission: stepOf(COMMISSION_STEPS, first(sp, MARKET_PARAMS.minCommission)),
    minSalary: stepOf(SALARY_STEPS, first(sp, MARKET_PARAMS.minSalary)),
    deadlineDays: stepOf(DEADLINE_STEPS, first(sp, MARKET_PARAMS.deadlineDays)),
    sort: MARKET_SORTS.find((s) => s.key === sort)?.key ?? "moi",
  };
}

/** Có điều kiện lọc nào không (sắp xếp không tính). */
export const isFiltering = (f: MarketFilter): boolean =>
  Boolean(f.q || f.field || f.province || f.minCommission || f.minSalary || f.deadlineDays);

/** Các điều kiện đem sang trang Theo dõi việc được (từ khoá, hạn nộp và cách sắp xếp không theo). */
export const hasFollowable = (f: MarketFilter): boolean =>
  Boolean(f.field || f.province || f.minCommission || f.minSalary);

/** Chuỗi tham số của các điều kiện theo dõi được, để mở trang Theo dõi việc với tiêu chí điền sẵn. */
export function followQuery(f: MarketFilter): string {
  const q = new URLSearchParams();
  if (f.field) q.set(MARKET_PARAMS.field, f.field);
  if (f.province) q.set(MARKET_PARAMS.province, f.province);
  if (f.minCommission) q.set(MARKET_PARAMS.minCommission, String(f.minCommission));
  if (f.minSalary) q.set(MARKET_PARAMS.minSalary, String(f.minSalary));
  return q.toString();
}

export type MarketJob = {
  title: string;
  company: string;
  fieldSlug: string;
  provinceSlugs: string[];
  commissionVnd: number;
  /** Triệu đồng/tháng; cả hai trống = thoả thuận */
  salaryMin: number | null;
  salaryMax: number | null;
  openedAt: Date;
  deadline: Date | null;
  /** Cần tìm người thay thế: luôn đứng đầu */
  replacement: boolean;
};

export type MarketCriteria = {
  /** Trống = mọi ngành */
  fields: readonly string[];
  /** Trống = mọi nơi */
  provinces: readonly string[];
  /** Triệu đồng; 0 = không đặt */
  minCommission: number;
  /** Triệu đồng/tháng; 0 = không đặt */
  minSalary: number;
};

type Criterion = Pick<MarketJob, "fieldSlug" | "provinceSlugs" | "commissionVnd" | "salaryMin" | "salaryMax">;

/**
 * Việc có đạt các điều kiện về ngành, nơi làm việc, hoa hồng và lương không. Lương xét theo mức cao nhất tin nêu; tin
 * "thoả thuận" không có con số nên không khớp khi đã đặt mức lương.
 */
export function meetsCriteria(j: Criterion, c: MarketCriteria): boolean {
  const top = j.salaryMax ?? j.salaryMin;
  return (
    (!c.fields.length || c.fields.includes(j.fieldSlug)) &&
    // Tin không ghi tỉnh là tuyển toàn quốc nên khớp với mọi tỉnh
    (!c.provinces.length || !j.provinceSlugs.length || j.provinceSlugs.some((p) => c.provinces.includes(p))) &&
    j.commissionVnd >= c.minCommission * 1_000_000 &&
    (!c.minSalary || (top !== null && top >= c.minSalary))
  );
}

const NO_DEADLINE = Number.MAX_SAFE_INTEGER;
const DAY_MS = 86_400_000;

export function filterMarket<T extends MarketJob>(jobs: readonly T[], f: MarketFilter, now = new Date()): T[] {
  const words = foldVi(f.q).split(/\s+/).filter(Boolean);
  const by: Record<MarketSort, (a: T, b: T) => number> = {
    moi: (a, b) => b.openedAt.getTime() - a.openedAt.getTime(),
    "hoa-hong": (a, b) => b.commissionVnd - a.commissionVnd,
    han: (a, b) => (a.deadline?.getTime() ?? NO_DEADLINE) - (b.deadline?.getTime() ?? NO_DEADLINE),
  };
  const criteria: MarketCriteria = {
    fields: f.field ? [f.field] : [],
    provinces: f.province ? [f.province] : [],
    minCommission: f.minCommission,
    minSalary: f.minSalary,
  };
  const until = now.getTime() + f.deadlineDays * DAY_MS;
  return jobs
    .filter((j) => {
      const text = foldVi(`${j.title} ${j.company}`);
      return (
        words.every((w) => text.includes(w)) &&
        meetsCriteria(j, criteria) &&
        // Tin không ghi hạn nộp thì không thuộc nhóm "sắp hết hạn"
        (!f.deadlineDays || (j.deadline !== null && j.deadline.getTime() <= until))
      );
    })
    .sort((a, b) => Number(b.replacement) - Number(a.replacement) || by[f.sort](a, b));
}
