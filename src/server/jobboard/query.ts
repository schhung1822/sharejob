/**
 * Lọc, sắp xếp và thống kê trên danh sách tin tuyển dụng. Hàm thuần (không chạm DB) - có unit test.
 * Khi chuyển sang bảng tin thật, phần lọc/phân trang sẽ thành truy vấn Prisma; các kiểu trả về giữ nguyên.
 */
import { formatSalaryRange, startOfVnDay, toDateInputValue } from "@/lib/format";
import { foldVi } from "@/lib/utils";
import { hasProvinceGeo } from "@/lib/vn-geo";
import {
  ABROAD,
  EXPERIENCE_BUCKETS,
  JOBS_PER_PAGE,
  MAP_JOBS_LIMIT,
  SALARY_BUCKETS,
  jobGroupOf,
  type FieldOption,
  type Job,
  type JobCompany,
  type JobFilters,
  type JobPreferences,
  type JobSummary,
  type MapJobsResult,
  type MarketCount,
  type MarketToday,
  type ProvinceOption,
  type ProvinceStat,
} from "@/lib/jobboard";

export function toSummary(job: Job): JobSummary {
  const {
    description: _d,
    requirements: _r,
    benefits: _b,
    workingTime: _w,
    headcount: _h,
    address: _a,
    acceptApplications: _ac,
    receivedByPlatform: _rp,
    aiAssisted: _ai,
    ...summary
  } = job;
  return summary;
}

function matchesSalary(job: Job, key: string): boolean {
  const bucket = SALARY_BUCKETS.find((b) => b.key === key);
  if (!bucket) return true;
  const negotiable = job.salaryMin === null && job.salaryMax === null;
  if ("negotiable" in bucket) return negotiable;
  if (negotiable) return false;
  const lo = job.salaryMin ?? 0;
  const hi = job.salaryMax ?? job.salaryMin ?? 0;
  return lo < bucket.max && hi >= bucket.min;
}

function matches(job: Job, f: JobFilters, tokens: string[]): boolean {
  if (f.province && !job.provinces.some((p) => p.slug === f.province)) return false;
  if (f.field && job.field.slug !== f.field) return false;
  if (f.company && job.company.slug !== f.company) return false;
  if (f.type && job.type !== f.type) return false;
  if (f.level && job.level !== f.level) return false;
  if (f.salary && !matchesSalary(job, f.salary)) return false;
  if (f.experience) {
    const bucket = EXPERIENCE_BUCKETS.find((b) => b.key === f.experience);
    if (bucket && (job.experienceYears < bucket.min || job.experienceYears > bucket.max)) return false;
  }
  if (tokens.length) {
    const haystack = foldVi(`${job.title} ${job.company.name} ${job.field.name} ${job.skills.join(" ")}`);
    if (!tokens.every((t) => haystack.includes(t))) return false;
  }
  return true;
}

export type JobSearchResult = { items: JobSummary[]; total: number; page: number; pageCount: number };

/** Các tin khớp mọi bộ lọc (giữ thứ tự của `jobs`). Từ khoá so khớp không dấu trên chức danh, công ty, ngành, kỹ năng. */
export function filterIn(jobs: Job[], filters: JobFilters): Job[] {
  const tokens = foldVi(filters.q ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
  return jobs.filter((j) => matches(j, filters, tokens));
}

/** `jobs` đã xếp mới nhất trước. */
export function searchIn(jobs: Job[], filters: JobFilters): JobSearchResult {
  const found = filterIn(jobs, filters);
  if (filters.sort === "luong-cao") {
    const top = (j: Job) => j.salaryMax ?? j.salaryMin ?? -1;
    found.sort((a, b) => top(b) - top(a) || b.postedAt.localeCompare(a.postedAt));
  }
  const pageCount = Math.max(1, Math.ceil(found.length / JOBS_PER_PAGE));
  const page = Math.min(Math.max(1, filters.page ?? 1), pageCount);
  const start = (page - 1) * JOBS_PER_PAGE;
  return { items: found.slice(start, start + JOBS_PER_PAGE).map(toSummary), total: found.length, page, pageCount };
}

/**
 * Việc phù hợp với khảo sát của ứng viên. Phải đúng một trong các ngành đã chọn, đúng một trong các nơi đã chọn
 * (tin "toàn quốc" không ghi nơi nào thì hợp mọi nơi) và không đòi nhiều năm kinh nghiệm hơn mức đã chọn; mức lương
 * khớp thì xếp trước. Chưa chọn ngành lẫn nơi làm thì không gợi ý (tránh trả về cả danh sách).
 */
export function recommendIn(jobs: Job[], prefs: JobPreferences, limit: number): { items: JobSummary[]; total: number } {
  if (!prefs.fields.length && !prefs.provinces.length) return { items: [], total: 0 };
  const maxYears = EXPERIENCE_BUCKETS.find((b) => b.key === prefs.experience)?.max;
  const fit: Array<{ job: Job; score: number }> = [];
  for (const job of jobs) {
    if (prefs.fields.length && !prefs.fields.includes(job.field.slug)) continue;
    if (prefs.provinces.length && job.provinces.length && !job.provinces.some((p) => prefs.provinces.includes(p.slug)))
      continue;
    if (maxYears !== undefined && job.experienceYears > maxYears) continue;
    fit.push({ job, score: prefs.salary && matchesSalary(job, prefs.salary) ? 1 : 0 });
  }
  // sort ổn định: cùng điểm thì giữ thứ tự gốc (mới nhất trước)
  fit.sort((a, b) => b.score - a.score);
  return { items: fit.slice(0, limit).map((f) => toSummary(f.job)), total: fit.length };
}

/** Việc cùng ngành, ưu tiên cùng nơi làm việc. */
export function relatedTo(jobs: Job[], job: Job, limit: number): JobSummary[] {
  const here = new Set(job.provinces.map((p) => p.slug));
  const sameSpot = (j: Job) => Number(j.provinces.some((p) => here.has(p.slug)));
  return jobs
    .filter((j) => j.id !== job.id && j.field.slug === job.field.slug)
    .sort((a, b) => sameSpot(b) - sameSpot(a) || b.postedAt.localeCompare(a.postedAt))
    .slice(0, limit)
    .map(toSummary);
}

/** Số việc theo từng tỉnh/thành (kể cả tỉnh chưa có việc) kèm 3 ngành tuyển nhiều nhất - dữ liệu cho bản đồ. */
export function provinceStats(jobs: Job[], provinces: ProvinceOption[]): ProvinceStat[] {
  const byProvince = new Map<string, { count: number; fields: Map<string, { name: string; count: number }> }>();
  for (const job of jobs) {
    for (const p of job.provinces) {
      const entry = byProvince.get(p.slug) ?? { count: 0, fields: new Map() };
      entry.count++;
      const f = entry.fields.get(job.field.slug) ?? { name: job.field.name, count: 0 };
      f.count++;
      entry.fields.set(job.field.slug, f);
      byProvince.set(p.slug, entry);
    }
  }
  return provinces.map((p) => {
    const entry = byProvince.get(p.slug);
    const topFields = entry
      ? [...entry.fields.entries()]
          .map(([slug, f]) => ({ slug, ...f }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"))
          .slice(0, 3)
      : [];
    return { ...p, count: entry?.count ?? 0, topFields };
  });
}

/**
 * Chấm việc làm của một tỉnh/thành cho bản đồ đường phố: tin có toạ độ, mới nhất trước, tối đa `limit`.
 * `total` là tổng số tin của tỉnh (kể cả tin không có toạ độ) để giao diện ghi rõ khi chỉ vẽ một phần.
 */
export function mapJobsIn(jobs: Job[], provinceSlug: string, limit = MAP_JOBS_LIMIT): MapJobsResult {
  const here = jobs.filter((j) => j.provinces.some((p) => p.slug === provinceSlug));
  const located = here.filter((j) => j.location && j.provinces[0]?.slug === provinceSlug);
  return {
    province: provinceSlug,
    total: here.length,
    jobs: located.slice(0, limit).map((j) => ({
      id: j.id,
      slug: j.slug,
      title: j.title,
      company: j.company.name,
      salary: formatSalaryRange(j.salaryMin, j.salaryMax),
      fieldName: j.field.name,
      group: jobGroupOf(j.field.slug),
      hot: j.urgent,
      lat: j.location!.lat,
      lng: j.location!.lng,
    })),
  };
}

/**
 * Tỉnh/thành mở trên bản đồ đường phố: tỉnh người xem chọn nếu có bản đồ; nếu không thì tỉnh mặc định trong cài đặt
 * (khi còn việc khớp bộ lọc), rồi tới tỉnh có bản đồ đang nhiều việc nhất.
 */
export function pickMapArea(stats: ProvinceStat[], wanted: string | undefined, preferred: string): string {
  const usable = stats.filter((s) => !s.isRemote && hasProvinceGeo(s.slug));
  if (wanted && usable.some((s) => s.slug === wanted)) return wanted;
  if (usable.some((s) => s.slug === preferred && s.count > 0)) return preferred;
  const top = [...usable].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"))[0];
  if (top && top.count > 0) return top.slug;
  return usable.some((s) => s.slug === preferred) ? preferred : (top?.slug ?? "ha-noi");
}

export type JobMapData = {
  /** Số việc khớp bộ lọc theo từng tỉnh/thành (không tính bộ lọc tỉnh) */
  stats: ProvinceStat[];
  /** Tổng số việc khớp bộ lọc trên cả nước */
  total: number;
  /** Tỉnh/thành đang mở trên bản đồ đường phố */
  area: string;
  areaJobs: MapJobsResult;
};

/** Dữ liệu trang bản đồ việc làm: lọc theo mọi bộ lọc trừ tỉnh, rồi lấy chấm của tỉnh đang xem. */
export function jobMapIn(jobs: Job[], provinces: ProvinceOption[], filters: JobFilters, preferred: string): JobMapData {
  const { province, company: _company, sort: _sort, page: _page, ...rest } = filters;
  const matched = filterIn(jobs, rest);
  const stats = provinceStats(matched, provinces);
  const area = pickMapArea(stats, province, preferred);
  return { stats, total: matched.length, area, areaJobs: mapJobsIn(matched, area) };
}

export function fieldStats(jobs: Job[], fields: FieldOption[]): Array<FieldOption & { count: number }> {
  const counts = new Map<string, number>();
  for (const job of jobs) counts.set(job.field.slug, (counts.get(job.field.slug) ?? 0) + 1);
  // Bằng số việc thì xếp theo tên - cùng quy tắc với marketToday() để các khối trên trang chủ không lệch thứ tự
  return fields
    .map((f) => ({ ...f, count: counts.get(f.slug) ?? 0 }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi"));
}

export function homeJobs(jobs: Job[], limit: number): { featured: JobSummary[]; latest: JobSummary[] } {
  const featured = jobs.filter((j) => j.featured).slice(0, limit);
  const taken = new Set(featured.map((j) => j.id));
  return {
    featured: featured.map(toSummary),
    latest: jobs
      .filter((j) => !taken.has(j.id))
      .slice(0, limit)
      .map(toSummary),
  };
}

export type CompanyStat = JobCompany & { jobCount: number; provinceNames: string[] };

export type CompanyPage = {
  company: JobCompany;
  jobs: JobSummary[];
  total: number;
  provinceNames: string[];
  fieldNames: string[];
};

/** Trang công ty: gom tin đang hiển thị của công ty đó; null khi không còn tin nào. */
export function companyPage(jobs: Job[], slug: string, limit = 40): CompanyPage | null {
  const mine = jobs.filter((j) => j.company.slug === slug);
  const first = mine[0];
  if (!first) return null;
  return {
    company: {
      ...first.company,
      // Logo và website có thể chỉ có ở một vài tin
      logo: first.company.logo ?? mine.find((j) => j.company.logo)?.company.logo ?? null,
      website: first.company.website || mine.find((j) => j.company.website)?.company.website,
    },
    jobs: mine.slice(0, limit).map(toSummary),
    total: mine.length,
    provinceNames: [...new Set(mine.flatMap((j) => j.provinces.map((p) => p.name)))],
    fieldNames: [...new Set(mine.map((j) => j.field.name))],
  };
}

export function topCompanies(jobs: Job[], limit: number): CompanyStat[] {
  const map = new Map<string, { company: JobCompany; jobCount: number; provinces: Map<string, number> }>();
  for (const job of jobs) {
    const entry = map.get(job.company.slug) ?? { company: job.company, jobCount: 0, provinces: new Map() };
    // Công ty có nhiều tin mà chỉ một số tin có logo: thẻ công ty dùng logo đó, không phụ thuộc tin nào mới nhất
    if (!entry.company.logo && job.company.logo) entry.company = { ...entry.company, logo: job.company.logo };
    entry.jobCount++;
    for (const p of job.provinces) entry.provinces.set(p.name, (entry.provinces.get(p.name) ?? 0) + 1);
    map.set(job.company.slug, entry);
  }
  return [...map.values()]
    .sort((a, b) => b.jobCount - a.jobCount)
    .slice(0, limit)
    .map((e) => ({
      ...e.company,
      jobCount: e.jobCount,
      provinceNames: [...e.provinces.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 2)
        .map(([name]) => name),
    }));
}

const DAY_MS = 86_400_000;

/**
 * Số liệu "thị trường hôm nay": tin mới 24 giờ, tin mới theo ngày trong `days` ngày gần nhất (giờ Việt Nam),
 * `top` ngành và tỉnh/thành nhiều việc nhất, vài tin mới nhất. `jobs` đã xếp mới nhất trước.
 * Tin có nhiều nơi làm việc được tính cho từng nơi (giống bản đồ), nên tổng theo tỉnh có thể lớn hơn tổng số tin.
 */
export function marketToday(
  jobs: Job[],
  now: Date,
  opts: { days?: number; top?: number; latest?: number } = {},
): MarketToday {
  const { days = 7, top = 5, latest = 4 } = opts;
  const start = startOfVnDay(now).getTime();
  const daily = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) daily.set(toDateInputValue(new Date(start - i * DAY_MS)), 0);
  const since = now.getTime() - DAY_MS;
  const fields = new Map<string, MarketCount>();
  const provinces = new Map<string, MarketCount>();
  const bump = (map: Map<string, MarketCount>, slug: string, name: string) => {
    const entry = map.get(slug) ?? { slug, name, count: 0 };
    entry.count++;
    map.set(slug, entry);
  };
  let newIn24h = 0;
  for (const job of jobs) {
    const posted = new Date(job.postedAt).getTime();
    if (posted >= since && posted <= now.getTime()) newIn24h++;
    const day = toDateInputValue(job.postedAt);
    const seen = daily.get(day);
    if (seen !== undefined) daily.set(day, seen + 1);
    bump(fields, job.field.slug, job.field.name);
    for (const p of job.provinces) bump(provinces, p.slug, p.name);
  }
  const rank = (map: Map<string, MarketCount>) =>
    [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "vi")).slice(0, top);
  return {
    today: toDateInputValue(now),
    newIn24h,
    open: jobs.length,
    companies: new Set(jobs.map((j) => j.company.slug)).size,
    daily: [...daily.entries()].map(([day, count]) => ({ day, count })),
    byField: rank(fields),
    byProvince: rank(provinces),
    latest: jobs.slice(0, latest).map(toSummary),
  };
}

export function jobTotals(jobs: Job[]): { jobs: number; companies: number; provinces: number } {
  const provinces = new Set<string>();
  for (const job of jobs)
    for (const p of job.provinces) if (!p.isRemote && p.slug !== ABROAD.slug) provinces.add(p.slug);
  return { jobs: jobs.length, companies: new Set(jobs.map((j) => j.company.slug)).size, provinces: provinces.size };
}

export type SuggestInput = {
  /** Chức danh mục tiêu trong hồ sơ */
  title: string;
  skills: string[];
  /** Slug ngành đã chọn trong hồ sơ */
  fields: string[];
  /** Chữ của tệp CV tải lên (khi chấm tệp) - chỉ để dò kỹ năng và chức danh của từng tin */
  text?: string;
};

const spaced = (s: string) =>
  ` ${foldVi(s)
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()} `;
const has = (haystack: string, term: string) => term.trim().length >= 2 && haystack.includes(spaced(term));

/**
 * Vài việc gần với CV vừa chấm: khớp kỹ năng, chức danh, ngành. Không có điểm khớp nào thì không gợi ý
 * (tránh đưa việc bất kỳ). Tính trên máy chủ, không dùng AI, không dùng câu trả lời khảo sát.
 */
export function suggestFor(jobs: Job[], input: SuggestInput, limit: number, now = new Date()): JobSummary[] {
  const skills = spaced(input.skills.join(" | "));
  const titleWords = spaced(input.title)
    .split(" ")
    .filter((w) => w.length >= 3);
  const text = input.text ? spaced(input.text) : "";
  return jobs
    .filter((j) => new Date(j.deadline).getTime() >= now.getTime())
    .map((job) => {
      const skillHits = job.skills.filter((s) => has(skills, s) || (text !== "" && has(text, s))).length;
      const jobTitle = spaced(job.title);
      const titleHits = titleWords.filter((w) => jobTitle.includes(` ${w} `)).length;
      const score =
        skillHits * 2 +
        // Một từ chung chung ("viên", "nhân") không đủ: cần hai từ, hoặc chức danh chỉ có một từ
        (titleHits >= Math.min(2, titleWords.length) && titleWords.length ? 3 + titleHits : 0) +
        (input.fields.includes(job.field.slug) ? 2 : 0) +
        (text !== "" && has(text, job.title) ? 3 : 0);
      return { job, score };
    })
    .filter((x) => x.score >= 2)
    .sort((a, b) => b.score - a.score || Number(b.job.acceptApplications) - Number(a.job.acceptApplications))
    .slice(0, limit)
    .map((x) => toSummary(x.job));
}
