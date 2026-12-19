/** Chuyển bản ghi JobPosting sang kiểu dữ liệu mà trang việc làm và form sử dụng. Không chạm DB. */
import type { Employer, JobPosting } from "@prisma/client";
import { jobLogoUrl } from "@/lib/job-logo";
import type { JobPostingForm } from "@/lib/job-posting";
import { parseRichText } from "@/lib/rich-text";
import {
  JOB_LEVELS,
  JOB_TYPES,
  resolveProvinces,
  type FieldOption,
  type Job,
  type JobLevel,
  type JobType,
  type ProvinceOption,
} from "@/lib/jobboard";
import { importedLogo } from "@/server/jobboard/imported";

export type PostingRow = Omit<JobPosting, "createdByAdminId"> & {
  // businessType chỉ cần ở form sửa tin; nơi chỉ đọc để hiển thị không phải lấy
  employer: Pick<Employer, "slug" | "name" | "taxCode" | "legalName" | "verifiedAt"> &
    Partial<Pick<Employer, "businessType" | "managed">>;
};

/** Tin của chính người đăng (trang quản lý tin): kèm mã và trạng thái xác minh của doanh nghiệp để dẫn tới đúng hồ sơ. */
export type OwnPostingRow = PostingRow & {
  employer: Pick<Employer, "id" | "verifyStatus">;
};

const asLevel = (v: string): JobLevel => ((JOB_LEVELS as readonly string[]).includes(v) ? (v as JobLevel) : "junior");
const asType = (v: string): JobType => ((JOB_TYPES as readonly string[]).includes(v) ? (v as JobType) : "full-time");

/** Tin đã duyệt → tin hiển thị. Trả null nếu tin chưa từng được duyệt. */
export function postingToJob(
  p: PostingRow,
  catalog: { provinces: ProvinceOption[]; fields: FieldOption[] },
): Job | null {
  if (!p.publishedAt || !p.deadline) return null;
  // Ngành / tỉnh đã bị admin tắt: vẫn hiện tin, chỉ không còn lọc được theo mục đó
  // Ngành là danh mục cố định (JOB_FIELDS) và form + máy chủ chỉ nhận ngành trong đó. Nhãn dự phòng chỉ để tin cũ
  // gắn ngành đã bị Admin tự thêm trước đây vẫn hiện được thay vì biến mất; người đăng chọn lại ngành khi sửa tin.
  const field = catalog.fields.find((f) => f.slug === p.fieldSlug) ?? { slug: p.fieldSlug, name: "Ngành khác" };
  const provinces = resolveProvinces(p.provinceSlugs, catalog.provinces);
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    company: {
      slug: p.employer.slug,
      name: p.employer.name,
      // Logo người đăng tải lên (đã duyệt cùng tin); không có thì chỉ tin nhập sẵn mới có logo.
      // Chỉ cần cột logoAt - không đọc bảng JobPostingLogo (chứa dữ liệu ảnh) khi dựng danh sách tin.
      logo: p.logoAt ? jobLogoUrl(p.slug, p.logoAt) : importedLogo(p.slug, p.employer.name),
      mark: null,
      size: "",
      fieldName: field.name,
      about: "",
      website: p.companyWebsite,
    },
    field,
    provinces,
    salaryMin: p.salaryMin,
    salaryMax: p.salaryMax,
    location: p.lat !== null && p.lng !== null ? { lat: p.lat, lng: p.lng } : null,
    experienceYears: p.experienceYears,
    level: asLevel(p.level),
    type: asType(p.type),
    headcount: p.headcount,
    skills: p.skills,
    postedAt: p.publishedAt.toISOString(),
    deadline: p.deadline.toISOString(),
    featured: false,
    urgent: false,
    description: parseRichText(p.description),
    requirements: parseRichText(p.requirements),
    benefits: parseRichText(p.benefits),
    workingTime: p.workingTime,
    address: p.address,
    // Chỉ doanh nghiệp đã được xác minh mới nhận hồ sơ qua sharejob.vn (cùng điều kiện với `canApply`)
    acceptApplications: p.acceptApplications && p.employer.verifiedAt !== null,
    ...(p.employer.managed ? { receivedByPlatform: true } : {}),
    ...(p.aiAssisted ? { aiAssisted: true } : {}),
  };
}

/** Giá trị điền sẵn cho form sửa tin (chủ tin tự xem). Ô xác nhận để trống: mỗi lần gửi phải tích lại. */
export function postingToForm(p: PostingRow): JobPostingForm {
  return {
    companyName: p.employer.name,
    companyWebsite: p.companyWebsite,
    title: p.title,
    // 0 = tin không ghi số lượng: để trống cho người sửa tự điền
    headcount: p.headcount > 0 ? String(p.headcount) : "",
    negotiable: p.salaryMin === null && p.salaryMax === null,
    salaryMin: p.salaryMin === null ? "" : String(p.salaryMin),
    salaryMax: p.salaryMax === null ? "" : String(p.salaryMax),
    fieldSlug: p.fieldSlug,
    provinceSlugs: p.provinceSlugs,
    address: p.address,
    level: asLevel(p.level),
    type: asType(p.type),
    experienceYears: String(p.experienceYears),
    requirements: p.requirements,
    description: p.description,
    benefits: p.benefits,
    workingTime: p.workingTime,
    skills: p.skills.join(", "),
    sourceUrl: p.sourceUrl,
    aiAssisted: p.aiAssisted,
    screeningQuestions: p.screeningQuestions ?? [],
    // Mỗi lần gửi tin phải xác nhận lại cam kết (như ô xác nhận quyền đăng tin)
    receiverDuty: false,
    taxCode: p.employer.taxCode ?? "",
    legalName: p.employer.legalName ?? "",
    businessType: p.employer.businessType ?? "COMPANY",
    confirmed: false,
    publicConsent: false,
  };
}
