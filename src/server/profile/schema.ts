import { z } from "zod";

/** Hồ sơ ứng viên - nguồn dữ kiện DUY NHẤT để điền CV. Không có trường dữ liệu nhạy cảm (CCCD, sức khoẻ, ngân hàng...). */

const year = z.coerce.number().int().min(1950).max(2100);
const monthYear = z
  .string()
  .trim()
  .regex(/^(0[1-9]|1[0-2])\/\d{4}$/, "Định dạng MM/YYYY, ví dụ 07/2021");
const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Liên kết cần bắt đầu bằng http:// hoặc https://")
  .default("");
const bullets = z.array(z.string().trim().min(1).max(300)).max(8).default([]);
const shortText = (max: number) => z.string().trim().max(max).default("");

export const VN_PHONE = /^(?:\+?84|0)(?:3|5|7|8|9)\d{8}$/;

export const educationSchema = z.object({
  schoolId: z.string().nullable().default(null),
  schoolName: z.string().trim().min(2, "Chọn trường học").max(160),
  major: shortText(120),
  degree: shortText(80),
  startYear: year.nullable().default(null),
  endYear: year.nullable().default(null),
  gpa: shortText(20),
  honors: shortText(200),
});

export const experienceSchema = z.object({
  company: z.string().trim().min(1, "Nhập tên công ty").max(160),
  title: z.string().trim().min(1, "Nhập chức danh").max(120),
  startDate: monthYear,
  endDate: z.union([monthYear, z.literal("")]).default(""),
  isCurrent: z.boolean().default(false),
  location: shortText(80),
  fieldId: z.string().nullable().default(null),
  bullets,
  skills: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
});

export const projectSchema = z.object({
  name: z.string().trim().min(1).max(160),
  role: shortText(100),
  link: optionalUrl,
  bullets,
  skills: z.array(z.string().trim().min(1).max(60)).max(15).default([]),
});

export const skillSchema = z.object({
  name: z.string().trim().min(1).max(60),
  level: z.coerce.number().int().min(0).max(5).default(0),
});
export const languageSchema = z.object({ name: z.string().trim().min(1).max(40), level: shortText(60) });
export const certificateSchema = z.object({
  name: z.string().trim().min(1).max(160),
  issuer: shortText(120),
  year: year.nullable().default(null),
});
export const activitySchema = z.object({ name: z.string().trim().min(1).max(160), role: shortText(100), bullets });

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, "Nhập họ và tên").max(80),
  workEmail: z.string().trim().toLowerCase().email("Email chưa đúng định dạng").max(160),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ""))
    .refine((v) => VN_PHONE.test(v), "Số điện thoại Việt Nam gồm 10 số, bắt đầu bằng 0"),
  city: shortText(60),
  birthYear: z.coerce
    .number()
    .int()
    .min(1940)
    // Tính lại mỗi lần kiểm tra (không chốt năm lúc khởi động máy chủ)
    .refine((y) => y <= new Date().getFullYear() - 16, "Bạn cần từ đủ 16 tuổi")
    .nullable()
    .default(null),
  targetTitle: z.string().trim().min(2, "Nhập chức danh mục tiêu").max(120),
  fieldIds: z.array(z.string()).min(1, "Chọn ít nhất 1 lĩnh vực").max(5, "Tối đa 5 lĩnh vực"),
  links: z
    .object({ linkedin: optionalUrl, portfolio: optionalUrl, github: optionalUrl })
    .default({ linkedin: "", portfolio: "", github: "" }),
  education: z.array(educationSchema).min(1, "Thêm ít nhất 1 trường học").max(5),
  experience: z.array(experienceSchema).max(12).default([]),
  projects: z.array(projectSchema).max(10).default([]),
  skills: z.array(skillSchema).max(40).default([]),
  languages: z.array(languageSchema).max(10).default([]),
  certificates: z.array(certificateSchema).max(15).default([]),
  activities: z.array(activitySchema).max(10).default([]),
});

export type ProfileInput = z.input<typeof profileSchema>;
export type Profile = z.output<typeof profileSchema>;

/** Phần lưu trong dataEnc (mọi thứ trừ các cột riêng). */
export type ProfileData = Omit<Profile, "fullName" | "workEmail" | "phone" | "city" | "birthYear" | "fieldIds">;

export function profileCompleteness(p: Partial<Profile>): number {
  const checks = [
    Boolean(p.fullName),
    Boolean(p.workEmail),
    Boolean(p.phone),
    Boolean(p.targetTitle),
    (p.fieldIds?.length ?? 0) > 0,
    (p.education?.length ?? 0) > 0,
    (p.experience?.length ?? 0) > 0 || (p.projects?.length ?? 0) > 0,
    (p.skills?.length ?? 0) >= 3,
    (p.languages?.length ?? 0) > 0,
    Boolean(p.city),
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

/** Số năm kinh nghiệm (gộp khoảng thời gian, không đếm trùng). */
export function yearsOfExperience(
  exps: Array<{ startDate: string; endDate?: string; isCurrent?: boolean }>,
  now = new Date(),
): number {
  const toMonth = (s: string) => {
    const [m, y] = s.split("/").map(Number);
    return y * 12 + (m - 1);
  };
  const nowM = now.getFullYear() * 12 + now.getMonth();
  const ranges = exps
    .filter((e) => /^\d{2}\/\d{4}$/.test(e.startDate))
    .map((e) => [toMonth(e.startDate), e.isCurrent || !e.endDate ? nowM : toMonth(e.endDate)] as [number, number])
    .filter(([a, b]) => b >= a)
    .sort((a, b) => a[0] - b[0]);
  let total = 0;
  let cur: [number, number] | null = null;
  for (const r of ranges) {
    if (!cur) cur = [...r];
    else if (r[0] <= cur[1]) cur[1] = Math.max(cur[1], r[1]);
    else {
      total += cur[1] - cur[0] + 1;
      cur = [...r];
    }
  }
  if (cur) total += cur[1] - cur[0] + 1;
  return Math.floor(total / 12);
}
