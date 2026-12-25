/** Kiểu dữ liệu, danh mục bộ lọc và URL của trang việc làm - dùng chung cho server và client. */
import { z } from "zod";
import type { RichBlock } from "@/lib/rich-text";

export const JOB_LEVELS = ["intern", "fresher", "junior", "middle", "senior", "lead", "manager"] as const;
export type JobLevel = (typeof JOB_LEVELS)[number];
export const JOB_LEVEL_LABELS: Record<JobLevel, string> = {
  intern: "Thực tập sinh",
  fresher: "Mới tốt nghiệp",
  junior: "Nhân viên",
  middle: "Chuyên viên",
  senior: "Chuyên viên cao cấp",
  lead: "Trưởng nhóm",
  manager: "Quản lý",
};

export const JOB_TYPES = ["full-time", "part-time", "internship", "contract"] as const;
export type JobType = (typeof JOB_TYPES)[number];
export const JOB_TYPE_LABELS: Record<JobType, string> = {
  "full-time": "Toàn thời gian",
  "part-time": "Bán thời gian",
  internship: "Thực tập",
  contract: "Hợp đồng, dự án",
};

/** Khoảng lương theo triệu đồng/tháng. `negotiable` = tin không công bố mức lương. */
export const SALARY_BUCKETS = [
  { key: "duoi-10", label: "Dưới 10 triệu", min: 0, max: 10 },
  { key: "10-15", label: "10 - 15 triệu", min: 10, max: 15 },
  { key: "15-25", label: "15 - 25 triệu", min: 15, max: 25 },
  { key: "25-40", label: "25 - 40 triệu", min: 25, max: 40 },
  { key: "tren-40", label: "Trên 40 triệu", min: 40, max: Number.POSITIVE_INFINITY },
  { key: "thoa-thuan", label: "Thoả thuận", negotiable: true },
] as const;

export const EXPERIENCE_BUCKETS = [
  { key: "chua-co", label: "Chưa có kinh nghiệm", min: 0, max: 0 },
  { key: "1-2", label: "1 - 2 năm", min: 1, max: 2 },
  { key: "3-4", label: "3 - 4 năm", min: 3, max: 4 },
  { key: "tu-5", label: "Từ 5 năm", min: 5, max: 99 },
] as const;

export const JOB_SORTS = [
  { key: "moi-nhat", label: "Mới nhất" },
  { key: "luong-cao", label: "Lương cao nhất" },
] as const;

export const JOBS_PER_PAGE = 15;

/**
 * Nhóm ngành cho màu chấm trên bản đồ đường phố. Tối đa 5 nhóm vì mắt chỉ tách tốt chừng đó màu;
 * thứ tự cố định khớp --chart-1..5. Ngành không thuộc nhóm nào (admin thêm mới) vào "Khác" màu xám.
 */
export const JOB_GROUPS = [
  { key: "sales", label: "Kinh doanh", fields: ["sales", "customer-service", "ecommerce"] },
  { key: "tech", label: "Công nghệ", fields: ["it", "data", "ai-agent", "automation"] },
  { key: "office", label: "Văn phòng", fields: ["operations", "finance", "hr"] },
  { key: "marketing", label: "Marketing", fields: ["marketing", "digital-marketing", "content", "design"] },
  { key: "education", label: "Giáo dục", fields: ["education"] },
] as const;
export type JobGroupKey = (typeof JOB_GROUPS)[number]["key"] | "other";
export const JOB_GROUP_OTHER_LABEL = "Khác";

export function jobGroupOf(fieldSlug: string): JobGroupKey {
  return JOB_GROUPS.find((g) => (g.fields as readonly string[]).includes(fieldSlug))?.key ?? "other";
}

/** Màu chấm của nhóm - biến CSS, đổi theo sáng/tối. */
export function jobGroupColor(group: JobGroupKey): string {
  const i = JOB_GROUPS.findIndex((g) => g.key === group);
  return i === -1 ? "var(--muted-foreground)" : `var(--chart-${i + 1})`;
}

/** Số chấm tối đa vẽ cho một tỉnh/thành - quá mức này chỉ vẽ tin mới nhất. */
export const MAP_JOBS_LIMIT = 300;

export type Region = "NORTH" | "CENTRAL" | "SOUTH";
export const REGION_LABELS: Record<Region, string> = { NORTH: "Miền Bắc", CENTRAL: "Miền Trung", SOUTH: "Miền Nam" };

export type ProvinceOption = { slug: string; name: string; region: Region | null; isRemote: boolean };
export type FieldOption = { slug: string; name: string };

/** Nơi làm việc ngoài Việt Nam: không nằm trong danh mục tỉnh/thành, không lên bản đồ, không tính vào số tỉnh/thành. */
export const ABROAD: ProvinceOption = { slug: "nuoc-ngoai", name: "Nước ngoài", region: null, isRemote: false };

/** Slug nơi làm việc của tin → mục trong danh mục; mục đã bị admin tắt thì bỏ qua. */
export function resolveProvinces(slugs: string[], catalog: ProvinceOption[]): ProvinceOption[] {
  return slugs.flatMap((s) => (s === ABROAD.slug ? ABROAD : (catalog.find((p) => p.slug === s) ?? [])));
}

export type JobCompany = {
  slug: string;
  name: string;
  /** Đường dẫn logo vuông (public/brand/employers/...); null = chưa có logo, hiện ô chữ cái */
  logo: string | null;
  /** Logo tự thiết kế cho công ty minh hoạ: hình vẽ (khoá trong company-mark.ts) trên ô màu thương hiệu */
  mark: { glyph: string; color: string } | null;
  /** Quy mô nhân sự, vd "100-499 nhân sự"; rỗng = chưa có thông tin */
  size: string;
  fieldName: string;
  about: string;
  /** Website hoặc fanpage công ty (tin do doanh nghiệp đăng) */
  website?: string;
};

export type Job = {
  id: string;
  slug: string;
  title: string;
  company: JobCompany;
  field: FieldOption;
  provinces: ProvinceOption[];
  /** Triệu đồng/tháng; cả hai null = thoả thuận */
  salaryMin: number | null;
  salaryMax: number | null;
  /** Vị trí nơi làm việc để chấm lên bản đồ; null = làm từ xa hoặc chưa có toạ độ */
  location: { lat: number; lng: number } | null;
  /** Số năm kinh nghiệm tối thiểu */
  experienceYears: number;
  level: JobLevel;
  type: JobType;
  headcount: number;
  skills: string[];
  postedAt: string;
  deadline: string;
  featured: boolean;
  urgent: boolean;
  /** Nội dung có định dạng (đoạn, danh sách, đậm nghiêng) - xem `@/lib/rich-text` */
  description: RichBlock[];
  requirements: RichBlock[];
  benefits: RichBlock[];
  workingTime: string;
  /** Địa chỉ nơi làm việc nếu nhà tuyển dụng có ghi */
  address?: string;
  /**
   * Tin nhận hồ sơ qua sharejob.vn (cách ứng tuyển duy nhất): tin do doanh nghiệp đã xác minh đăng từ 16/12/2026.
   * Tin minh hoạ, tin nhập sẵn và tin đăng trước đó luôn false - các tin này hiện ghi chưa nhận hồ sơ.
   */
  acceptApplications: boolean;
  /** sharejob.vn nhận hồ sơ thay doanh nghiệp chưa có tài khoản (phải nói rõ trên trang tin) */
  receivedByPlatform?: boolean;
  /** Người đăng đã dùng AI để viết nháp nội dung tin: trang tin phải ghi nhãn (Luật AI 134/2025). */
  aiAssisted?: boolean;
};

/** Bản rút gọn cho thẻ việc làm - không mang nội dung mô tả. */
export type JobSummary = Omit<
  Job,
  | "description"
  | "requirements"
  | "benefits"
  | "workingTime"
  | "headcount"
  | "address"
  | "acceptApplications"
  | "receivedByPlatform"
  | "aiAssisted"
>;

/** Một dòng trong bảng "nhu cầu tuyển dụng": ngành hoặc tỉnh/thành kèm số việc đang tuyển. */
export type MarketCount = { slug: string; name: string; count: number };

/** Số liệu cho khối "Thị trường việc làm hôm nay" ở trang chủ - tất cả đếm từ tin đang tuyển. */
export type MarketToday = {
  /** Hôm nay theo giờ Việt Nam, dạng yyyy-MM-dd */
  today: string;
  /** Số tin đăng trong 24 giờ gần nhất */
  newIn24h: number;
  open: number;
  companies: number;
  /** Số tin đăng mới theo ngày (giờ Việt Nam), 7 ngày gần nhất, cũ → mới; phần tử cuối là hôm nay */
  daily: Array<{ day: string; count: number }>;
  byField: MarketCount[];
  byProvince: MarketCount[];
  latest: JobSummary[];
};

/** Một chấm trên bản đồ đường phố - chỉ mang đủ thông tin cho tooltip và danh sách bên cạnh. */
export type MapJob = {
  id: string;
  slug: string;
  title: string;
  company: string;
  /** Mức lương đã định dạng, vd "15 - 25 triệu" */
  salary: string;
  fieldName: string;
  group: JobGroupKey;
  /** Tin tuyển gấp - vẽ chấm lớn có ngọn lửa */
  hot: boolean;
  lat: number;
  lng: number;
};

export type MapJobsResult = { province: string; total: number; jobs: MapJob[] };

const GROUP_KEYS = [
  "sales",
  "tech",
  "office",
  "marketing",
  "education",
  "other",
] as const satisfies readonly JobGroupKey[];
/** Kiểm tra dữ liệu /api/viec-lam/ban-do ở phía trình duyệt trước khi vẽ. */
export const mapJobsResultSchema: z.ZodType<MapJobsResult> = z.object({
  province: z.string(),
  total: z.number().int().min(0),
  jobs: z.array(
    z.object({
      id: z.string(),
      slug: z.string(),
      title: z.string(),
      company: z.string(),
      salary: z.string(),
      fieldName: z.string(),
      group: z.enum(GROUP_KEYS),
      hot: z.boolean(),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
    }),
  ),
});

export type ProvinceStat = ProvinceOption & {
  count: number;
  topFields: Array<{ slug: string; name: string; count: number }>;
};

/** Tiêu chí tìm việc suy ra từ khảo sát của ứng viên: chọn nhiều ngành và nơi làm, một mức kinh nghiệm và một mức lương. */
export type JobPreferences = { fields: string[]; provinces: string[]; experience?: string; salary?: string };

export type JobFilters = {
  q?: string;
  province?: string;
  field?: string;
  company?: string;
  salary?: string;
  experience?: string;
  type?: string;
  level?: string;
  sort?: string;
  page?: number;
};

/** Tên tham số trên URL (tiếng Việt không dấu). */
export const JOB_PARAMS = {
  q: "q",
  province: "tinh",
  field: "nganh",
  company: "cong-ty",
  salary: "luong",
  experience: "kinh-nghiem",
  type: "loai",
  level: "cap-bac",
  sort: "sap-xep",
  page: "trang",
} as const satisfies Record<keyof JobFilters, string>;

const text = z
  .string()
  .trim()
  .max(80)
  .transform((v) => v || undefined)
  .optional()
  .catch(undefined);
const filtersSchema = z.object({
  q: text,
  province: text,
  field: text,
  company: text,
  salary: text,
  experience: text,
  type: text,
  level: text,
  sort: text,
  page: z.coerce.number().int().min(1).max(999).optional().catch(undefined),
});

/** Đọc bộ lọc từ query string - giá trị lạ/không hợp lệ bị bỏ qua thay vì báo lỗi. */
export function parseJobFilters(searchParams: Record<string, string | string[] | undefined>): JobFilters {
  const raw: Record<string, unknown> = {};
  for (const [key, param] of Object.entries(JOB_PARAMS)) {
    const v = searchParams[param];
    raw[key] = Array.isArray(v) ? v[0] : v;
  }
  const parsed = filtersSchema.safeParse(raw);
  if (!parsed.success) return {};
  const f = parsed.data;
  const known = <T extends { key: string }>(list: readonly T[], v?: string) =>
    v && list.some((x) => x.key === v) ? v : undefined;
  return {
    ...f,
    salary: known(SALARY_BUCKETS, f.salary),
    experience: known(EXPERIENCE_BUCKETS, f.experience),
    sort: known(JOB_SORTS, f.sort),
    type: f.type && (JOB_TYPES as readonly string[]).includes(f.type) ? f.type : undefined,
    level: f.level && (JOB_LEVELS as readonly string[]).includes(f.level) ? f.level : undefined,
  };
}

/** Đường dẫn danh sách việc làm với bộ lọc; đổi bộ lọc thì quay về trang 1 trừ khi `patch` nêu rõ trang. */
export function jobsHref(filters: JobFilters = {}, patch: Partial<JobFilters> = {}): string {
  const next: JobFilters = { ...filters, ...patch };
  if (!("page" in patch)) next.page = undefined;
  const qs = new URLSearchParams();
  for (const [key, param] of Object.entries(JOB_PARAMS) as Array<[keyof JobFilters, string]>) {
    const v = next[key];
    if (v === undefined || v === "" || (key === "page" && v === 1) || (key === "sort" && v === JOB_SORTS[0].key))
      continue;
    qs.set(param, String(v));
  }
  const s = qs.toString();
  return s ? `/viec-lam?${s}` : "/viec-lam";
}

export const JOB_MAP_PATH = "/ban-do-viec-lam";

/** Bộ lọc dùng được trên trang bản đồ việc làm (không có công ty, sắp xếp, phân trang). */
export const JOB_MAP_FILTER_KEYS = ["q", "province", "field", "salary", "experience", "level", "type"] as const;
export type JobMapFilters = Pick<JobFilters, (typeof JOB_MAP_FILTER_KEYS)[number]>;

/** Chỉ giữ các bộ lọc trang bản đồ dùng. */
export function toJobMapFilters(filters: JobFilters): JobMapFilters {
  const out: JobMapFilters = {};
  for (const key of JOB_MAP_FILTER_KEYS) if (filters[key]) out[key] = filters[key];
  return out;
}

/** Đường dẫn trang bản đồ việc làm với bộ lọc - cùng tên tham số với trang danh sách. */
export function jobMapHref(filters: JobMapFilters = {}): string {
  const qs = new URLSearchParams();
  for (const key of JOB_MAP_FILTER_KEYS) {
    const v = filters[key];
    if (v) qs.set(JOB_PARAMS[key], v);
  }
  const s = qs.toString();
  return s ? `${JOB_MAP_PATH}?${s}` : JOB_MAP_PATH;
}

/** Tỉnh/thành, ngành đang lọc và tiêu đề trang danh sách tương ứng, vd "Việc làm IT - Phần mềm ở Hà Nội". */
export function describeJobFilters(
  filters: JobFilters,
  catalog: { provinces: ProvinceOption[]; fields: FieldOption[] },
  company: JobCompany | null = null,
): { province?: ProvinceOption; field?: FieldOption; title: string } {
  const province = catalog.provinces.find((p) => p.slug === filters.province);
  const field = catalog.fields.find((f) => f.slug === filters.field);
  let title = field ? `Việc làm ${field.name}` : "Việc làm";
  if (company) title += ` tại ${company.name}`;
  if (province) title += province.isRemote ? ` - ${province.name}` : ` ở ${province.name}`;
  if (!field && !company && !province) title = filters.q ? `Việc làm "${filters.q}"` : "Tất cả việc làm";
  return { province, field, title };
}

export const companyHref = (company: Pick<JobCompany, "slug">): string => `/cong-ty/${company.slug}`;

export function jobHref(job: Pick<Job, "slug">): string {
  return `/viec-lam/${job.slug}`;
}

/** "Hà Nội", "Hà Nội, Đà Nẵng", "Hà Nội và 2 nơi khác" */
export function jobLocationLabel(provinces: Array<Pick<ProvinceOption, "name">>): string {
  if (!provinces.length) return "Toàn quốc";
  if (provinces.length <= 2) return provinces.map((p) => p.name).join(", ");
  return `${provinces[0].name} và ${provinces.length - 1} nơi khác`;
}

export function experienceLabel(years: number): string {
  return years <= 0 ? "Không yêu cầu kinh nghiệm" : `Từ ${years} năm kinh nghiệm`;
}
