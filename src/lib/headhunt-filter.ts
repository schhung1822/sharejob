import { foldVi } from "@/lib/utils";

/**
 * Lọc và sắp xếp chợ việc của cộng tác viên (kênh Tuyển hộ và kênh Chia sẻ link). Phần thuần, bộ lọc nằm hết trên URL.
 */

export const COMMISSION_STEPS = [5, 10, 20, 30] as const;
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
  sort: MarketSort;
};

export const MARKET_PARAMS = {
  q: "q",
  field: "nganh",
  province: "tinh",
  minCommission: "hoa-hong",
  sort: "sap-xep",
} as const;

type SearchParams = Record<string, string | string[] | undefined>;

export function parseMarketFilter(sp: SearchParams): MarketFilter {
  const get = (name: string) => {
    const v = sp[name];
    return ((Array.isArray(v) ? v[0] : v) ?? "").trim();
  };
  const slug = (v: string) => (/^[a-z0-9-]{1,80}$/.test(v) ? v : "");
  const min = Number(get(MARKET_PARAMS.minCommission));
  const sort = get(MARKET_PARAMS.sort);
  return {
    q: get(MARKET_PARAMS.q).slice(0, 80),
    field: slug(get(MARKET_PARAMS.field)),
    province: slug(get(MARKET_PARAMS.province)),
    minCommission: (COMMISSION_STEPS as readonly number[]).includes(min) ? min : 0,
    sort: MARKET_SORTS.find((s) => s.key === sort)?.key ?? "moi",
  };
}

/** Có điều kiện lọc nào không (sắp xếp không tính). */
export const isFiltering = (f: MarketFilter): boolean => Boolean(f.q || f.field || f.province || f.minCommission);

export type MarketJob = {
  title: string;
  company: string;
  fieldSlug: string;
  provinceSlugs: string[];
  commissionVnd: number;
  openedAt: Date;
  deadline: Date | null;
  /** Cần tìm người thay thế: luôn đứng đầu */
  replacement: boolean;
};

const NO_DEADLINE = Number.MAX_SAFE_INTEGER;

export function filterMarket<T extends MarketJob>(jobs: readonly T[], f: MarketFilter): T[] {
  const words = foldVi(f.q).split(/\s+/).filter(Boolean);
  const by: Record<MarketSort, (a: T, b: T) => number> = {
    moi: (a, b) => b.openedAt.getTime() - a.openedAt.getTime(),
    "hoa-hong": (a, b) => b.commissionVnd - a.commissionVnd,
    han: (a, b) => (a.deadline?.getTime() ?? NO_DEADLINE) - (b.deadline?.getTime() ?? NO_DEADLINE),
  };
  return jobs
    .filter((j) => {
      const text = foldVi(`${j.title} ${j.company}`);
      return (
        words.every((w) => text.includes(w)) &&
        (!f.field || j.fieldSlug === f.field) &&
        // Tin không ghi tỉnh là tuyển toàn quốc nên khớp với mọi tỉnh
        (!f.province || !j.provinceSlugs.length || j.provinceSlugs.includes(f.province)) &&
        j.commissionVnd >= f.minCommission * 1_000_000
      );
    })
    .sort((a, b) => Number(b.replacement) - Number(a.replacement) || by[f.sort](a, b));
}
