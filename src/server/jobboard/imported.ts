/** Bộ tin nhập sẵn (prisma/seed/iconnex-jobs.ts) ở dạng hiển thị - dùng khi chưa cấu hình cơ sở dữ liệu. */
import { resolveProvinces, type FieldOption, type Job, type ProvinceOption } from "@/lib/jobboard";
import { linesToBlocks } from "@/lib/rich-text";
import { slugify } from "@/lib/utils";
import { IMPORTED_JOBS, type ImportedJob } from "../../../prisma/seed/iconnex-jobs";

/** Địa chỉ trang của một tin nhập sẵn - giống nhau dù đọc từ bộ này hay từ cơ sở dữ liệu. */
export function importedJobSlug(job: Pick<ImportedJob, "title" | "company" | "sourceId">): string {
  return `${slugify(`${job.title} ${job.company}`, 72)}-ic${job.sourceId}`;
}

/** Logo chủ dịch vụ cung cấp: tên công ty → file trong public/brand/employers/ (JOB_LOGOS trong script logo). */
const IMPORTED_LOGOS: Record<string, string> = {
  "FPT IS": "fpt-is",
  Pasal: "pasal",
  iConnex: "iconnex-vn",
  "Lam Research Taiwan": "lam-research",
  "Astronergy Solar": "astronergy",
  Techcombank: "techcombank",
};

/**
 * Logo của một tin trong bộ nhập sẵn. Phải khớp cả địa chỉ tin lẫn tên công ty: tin người khác đăng dưới cùng
 * tên công ty không được mang logo (tránh mạo danh), tin đã đổi sang công ty khác cũng vậy.
 */
export function importedLogo(slug: string, companyName: string): string | null {
  const file = IMPORTED_LOGOS[companyName];
  if (!file || !IMPORTED_JOBS.some((j) => j.company === companyName && importedJobSlug(j) === slug)) return null;
  return `/brand/employers/${file}.png`;
}

/** Tin này có nằm trong bộ nhập từ iconnex.vn không (theo địa chỉ trang tin). */
export function isImportedJob(slug: string): boolean {
  return IMPORTED_JOBS.some((j) => importedJobSlug(j) === slug);
}

/** Tin còn hạn tại thời điểm `now`, mới nhất trước. */
export function importedJobs(catalog: { provinces: ProvinceOption[]; fields: FieldOption[] }, now: Date): Job[] {
  return IMPORTED_JOBS.filter((j) => new Date(j.deadline) > now)
    .sort((a, b) => Date.parse(b.postedAt) - Date.parse(a.postedAt))
    .map((j) => {
      const field = catalog.fields.find((f) => f.slug === j.fieldSlug) ?? { slug: j.fieldSlug, name: "Ngành khác" };
      const slug = importedJobSlug(j);
      return {
        id: `ic${j.sourceId}`,
        slug,
        title: j.title,
        company: {
          slug: slugify(j.company),
          name: j.company,
          logo: importedLogo(slug, j.company),
          mark: null,
          size: "",
          fieldName: field.name,
          about: "",
          website: j.companyWebsite,
        },
        field,
        provinces: resolveProvinces(j.provinceSlugs, catalog.provinces),
        salaryMin: j.salaryMin,
        salaryMax: j.salaryMax,
        location: j.location,
        experienceYears: j.experienceYears,
        level: j.level,
        type: j.type,
        headcount: j.headcount,
        skills: j.skills,
        postedAt: new Date(j.postedAt).toISOString(),
        deadline: new Date(j.deadline).toISOString(),
        featured: false,
        urgent: false,
        description: linesToBlocks(j.description),
        requirements: linesToBlocks(j.requirements),
        benefits: linesToBlocks(j.benefits),
        workingTime: j.workingTime,
        address: j.address,
        acceptApplications: false,
      };
    });
}
