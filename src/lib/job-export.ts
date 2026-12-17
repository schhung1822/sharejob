/** Chuyển một tin tuyển dụng sang dạng khác: văn bản JD để tạo CV, và dữ liệu có cấu trúc cho công cụ tìm kiếm. */
import { formatSalaryRange } from "@/lib/format";
import { blocksToHtml, blocksToLines, type RichBlock } from "@/lib/rich-text";
import {
  ABROAD,
  JOB_LEVEL_LABELS,
  JOB_TYPE_LABELS,
  experienceLabel,
  jobLocationLabel,
  type Job,
  type JobType,
} from "@/lib/jobboard";

const bullets = (title: string, blocks: RichBlock[]) => {
  const items = blocksToLines(blocks);
  return items.length ? [`${title}:`, ...items.map((i) => `- ${i}`), ""] : [];
};

/** Văn bản mô tả công việc để điền sẵn vào ô tạo CV. Không kèm thông tin liên hệ nhận hồ sơ. */
export function jobToJdText(job: Job): string {
  return [
    `Vị trí: ${job.title}`,
    `Công ty: ${job.company.name}`,
    `Ngành: ${job.field.name}`,
    `Nơi làm việc: ${jobLocationLabel(job.provinces)}`,
    `Mức lương: ${formatSalaryRange(job.salaryMin, job.salaryMax)}`,
    `Cấp bậc: ${JOB_LEVEL_LABELS[job.level]} · ${JOB_TYPE_LABELS[job.type]}`,
    `Kinh nghiệm: ${experienceLabel(job.experienceYears)}`,
    "",
    ...bullets("Mô tả công việc", job.description),
    ...bullets("Yêu cầu ứng viên", job.requirements),
    ...(job.skills.length ? [`Kỹ năng: ${job.skills.join(", ")}`, ""] : []),
    ...bullets("Quyền lợi", job.benefits),
  ]
    .join("\n")
    .trim();
}

const EMPLOYMENT_TYPE: Record<JobType, string> = {
  "full-time": "FULL_TIME",
  "part-time": "PART_TIME",
  internship: "INTERN",
  contract: "CONTRACTOR",
};

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type JobPostingJsonLdOptions = {
  /** Địa chỉ gốc của trang, không có "/" cuối (vd https://sharejob.vn); có thì thêm url, logo tuyệt đối. */
  baseUrl?: string;
  /** Ứng viên nộp hồ sơ ngay trên sharejob.vn (tin nhận hồ sơ, còn hạn, văn bản pháp lý đã công bố đủ). */
  directApply?: boolean;
};

/**
 * Google for Jobs bắt buộc có địa điểm: nơi làm việc có nước (addressCountry) hoặc làm từ xa.
 * Tin ở nước ngoài không ghi rõ nước thì thiếu thông tin bắt buộc - bỏ cả khối dữ liệu còn hơn xuất khối lỗi.
 */
export function jobPostingHasValidLocation(job: Job): boolean {
  return job.provinces.some((p) => p.isRemote || p.slug !== ABROAD.slug);
}

/** schema.org JobPosting. CHỈ dùng cho tin thật - không gắn cho dữ liệu minh hoạ. */
export function jobPostingJsonLd(job: Job, opts: JobPostingJsonLdOptions = {}): Record<string, unknown> {
  const base = opts.baseUrl?.replace(/\/+$/, "") ?? "";
  const logo = job.company.logo
    ? job.company.logo.startsWith("/")
      ? base
        ? `${base}${job.company.logo}`
        : null
      : job.company.logo
    : null;
  const section = (title: string, blocks: RichBlock[]) =>
    blocks.length ? `<p>${title}</p>${blocksToHtml(blocks)}` : "";
  const body =
    section("Mô tả công việc", job.description) +
    section("Yêu cầu ứng viên", job.requirements) +
    section("Quyền lợi", job.benefits);
  const onSite = job.provinces.filter((p) => !p.isRemote && p.slug !== ABROAD.slug);
  const remote = job.provinces.some((p) => p.isRemote);
  const hasSalary = job.salaryMin !== null || job.salaryMax !== null;
  return {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: job.title,
    description: body || `<p>${escapeHtml(`${job.title} tại ${job.company.name}`)}</p>`,
    datePosted: job.postedAt,
    validThrough: job.deadline,
    employmentType: EMPLOYMENT_TYPE[job.type],
    directApply: opts.directApply === true,
    ...(base ? { url: `${base}/viec-lam/${job.slug}` } : {}),
    identifier: { "@type": "PropertyValue", name: job.company.name, value: job.slug },
    hiringOrganization: {
      "@type": "Organization",
      name: job.company.name,
      ...(job.company.website ? { sameAs: job.company.website } : {}),
      ...(logo ? { logo } : {}),
    },
    ...(onSite.length
      ? {
          jobLocation: onSite.map((p) => ({
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              ...(job.address && onSite.length === 1 ? { streetAddress: job.address } : {}),
              addressLocality: p.name,
              addressRegion: p.name,
              addressCountry: "VN",
            },
          })),
        }
      : {}),
    // TELECOMMUTE chỉ dành cho tin làm từ xa hoàn toàn; tin vừa có nơi làm việc vừa cho làm từ xa chỉ khai nơi làm việc
    ...(remote && onSite.length === 0
      ? { jobLocationType: "TELECOMMUTE", applicantLocationRequirements: { "@type": "Country", name: "Vietnam" } }
      : {}),
    ...(hasSalary
      ? {
          baseSalary: {
            "@type": "MonetaryAmount",
            currency: "VND",
            value: {
              "@type": "QuantitativeValue",
              unitText: "MONTH",
              ...(job.salaryMin !== null ? { minValue: Math.round(job.salaryMin * 1_000_000) } : {}),
              ...(job.salaryMax !== null ? { maxValue: Math.round(job.salaryMax * 1_000_000) } : {}),
            },
          },
        }
      : {}),
  };
}

/** Chuỗi JSON an toàn để đặt trong thẻ <script>: nội dung người đăng tin không thể đóng thẻ sớm. */
export function jsonForScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
