import type { ParsedCv } from "@/lib/cv-parse";
import { isDocVersionAtLeast } from "@/lib/job-application";
import { foldVi } from "@/lib/utils";

/**
 * Bản nháp hồ sơ đọc từ tệp CV, cùng hình dạng với giá trị của form Hồ sơ (src/app/app/ho-so/profile-form.tsx).
 * Bản nháp chỉ sống trên trình duyệt của ứng viên: máy chủ không lưu tệp, chữ của tệp hay bản nháp. Ứng viên xem lại,
 * sửa rồi bấm Lưu hồ sơ như khi tự gõ.
 */

/** Văn bản đang công bố phải nêu việc đọc tệp CV để điền hồ sơ và việc phân loại hồ sơ bằng quy tắc. */
export const CV_IMPORT_MIN_PRIVACY_VERSION = "2.11.0";
export const CV_IMPORT_MIN_TERMS_VERSION = "2.9.0";

/** Hai văn bản đang công bố (null: chưa có bản nào) đã đủ phiên bản cho việc đọc tệp CV và phân loại hồ sơ chưa. */
export function cvImportDocsReady(termsVersion: string | null, privacyVersion: string | null): boolean {
  return (
    termsVersion !== null &&
    privacyVersion !== null &&
    isDocVersionAtLeast(termsVersion, CV_IMPORT_MIN_TERMS_VERSION) &&
    isDocVersionAtLeast(privacyVersion, CV_IMPORT_MIN_PRIVACY_VERSION)
  );
}

export const CV_IMPORT_ACCEPT = ".pdf,.docx,image/png,image/jpeg,image/webp";
export const CV_IMPORT_ACCEPT_NO_IMAGE = ".pdf,.docx";
/** Ảnh chụp CV: tối đa bấy nhiêu trang mỗi lần đọc (nhận dạng chữ tốn CPU). */
export const CV_IMPORT_MAX_IMAGES = 3;
/** Tổng dung lượng ảnh của một lần đọc: dưới giới hạn 8 MB mỗi yêu cầu của máy chủ (next.config.ts). */
export const CV_IMPORT_MAX_IMAGE_BYTES = 7 * 1024 * 1024;

export type DraftEducation = {
  schoolId: string | null;
  schoolName: string;
  major: string;
  degree: string;
  startYear: string;
  endYear: string;
  gpa: string;
  honors: string;
};
export type DraftExperience = {
  company: string;
  title: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  location: string;
  fieldId: string | null;
  bulletsText: string;
  skillsText: string;
};
export type DraftProject = { name: string; role: string; link: string; bulletsText: string; skillsText: string };
export type DraftLanguage = { name: string; level: string };
export type DraftCertificate = { name: string; issuer: string; year: string };
export type DraftActivity = { name: string; role: string; bulletsText: string };

export type ProfileDraft = {
  fullName: string;
  workEmail: string;
  phone: string;
  city: string;
  birthYear: string;
  targetTitle: string;
  fieldIds: string[];
  links: { linkedin: string; portfolio: string; github: string };
  education: DraftEducation[];
  experience: DraftExperience[];
  projects: DraftProject[];
  skills: string[];
  languages: DraftLanguage[];
  certificates: DraftCertificate[];
  activities: DraftActivity[];
};

export type SchoolOption = { id: string; name: string; shortName: string | null };

const key = (s: string) =>
  foldVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Bỏ chữ "trường" ở đầu để "Trường Đại học Bách khoa Hà Nội" khớp "Đại học Bách khoa Hà Nội". */
const schoolKey = (s: string) => key(s).replace(/^truong /, "");

/**
 * Khớp tên trường đọc được với danh mục: chỉ khi TRÙNG TÊN (không phân biệt dấu, hoa thường, chữ "Trường" ở đầu, phần
 * viết tắt trong ngoặc ở cuối như "(HUST)"). Không khớp gần đúng và không khớp chỉ bằng tên viết tắt: sai trường là sai
 * dữ kiện trên CV ("Cao đẳng Y tế Huế" không phải "Đại học Huế" dù tên viết tắt của trường đó là HUE).
 */
export function matchSchool(name: string, schools: SchoolOption[]): SchoolOption | null {
  const wanted = schoolKey(name.replace(/\s*[(\[][^()\[\]]{0,20}[)\]]\s*$/, ""));
  if (!wanted) return null;
  return schools.find((s) => schoolKey(s.name) === wanted) ?? null;
}

/**
 * Trường có thể đúng, đoán theo tên viết tắt viết HOA đứng riêng trong tên ("HUST", "ĐH NEU"). Chỉ để gợi ý trong mục
 * "Cần xem lại": không tự gắn trường, ứng viên tự chọn.
 */
export function guessSchool(name: string, schools: SchoolOption[]): SchoolOption | null {
  const tokens = new Set(
    name
      .slice(0, 200)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 3 && t === t.toUpperCase()),
  );
  if (!tokens.size) return null;
  const hits = schools.filter((s) => s.shortName && tokens.has(s.shortName));
  return hits.length === 1 ? hits[0] : null;
}

const year = (y: number | null) => (y === null ? "" : String(y));

/** Ngày của một vị trí: "MM/YYYY"; tệp chỉ ghi năm thì để "/YYYY" cho ứng viên điền thêm tháng (không tự đặt tháng). */
function draftDate(date: string, y: number | null): string {
  if (date) return date;
  return y === null ? "" : `/${y}`;
}

export type DraftNote = { where: string; text: string };

/** Chuyển kết quả đọc tệp sang bản nháp của form, kèm các chỗ ứng viên cần xem lại. */
export function toProfileDraft(
  cv: ParsedCv,
  catalogs: { schools: SchoolOption[]; fieldIds: string[] },
): { draft: ProfileDraft; notes: DraftNote[] } {
  const notes: DraftNote[] = [];
  const experience: DraftExperience[] = cv.experience.map((e, i) => {
    const where = `Kinh nghiệm ${i + 1}`;
    if (!e.company || !e.title) notes.push({ where, text: "Chưa tách được tên công ty hoặc chức danh." });
    if (!e.startDate || (!e.isCurrent && !e.endDate))
      notes.push({ where, text: "Tệp chỉ ghi năm. Bạn điền thêm tháng (MM/YYYY)." });
    return {
      company: e.company,
      title: e.title,
      startDate: draftDate(e.startDate, e.startYear),
      endDate: e.isCurrent ? "" : draftDate(e.endDate, e.endYear),
      isCurrent: e.isCurrent,
      location: e.location,
      fieldId: null,
      bulletsText: e.bullets.join("\n"),
      skillsText: "",
    };
  });
  const education: DraftEducation[] = cv.education.map((e, i) => {
    const school = matchSchool(e.schoolName, catalogs.schools);
    if (!school) {
      const guess = guessSchool(e.schoolName, catalogs.schools);
      notes.push({
        where: `Học vấn ${i + 1}`,
        text: guess
          ? `Chưa khớp với danh mục trường. Có thể là "${guess.name}": bạn chọn lại trường trong danh sách.`
          : "Chưa khớp với danh mục trường. Bạn chọn lại trường trong danh sách.",
      });
    }
    return {
      schoolId: school?.id ?? null,
      schoolName: school?.name ?? e.schoolName,
      major: e.major,
      degree: e.degree,
      startYear: year(e.startYear),
      endYear: year(e.endYear),
      gpa: e.gpa,
      honors: "",
    };
  });
  if (cv.cityAlias)
    notes.push({
      where: "Liên hệ",
      text: `Tệp ghi nơi ở "${cv.cityAlias}". Đã đổi theo danh mục tỉnh/thành hiện hành thành "${cv.city}": bạn kiểm tra lại.`,
    });
  if (cv.targetTitleInferred)
    notes.push({
      where: "Chức danh",
      text: "Tệp không ghi chức danh mục tiêu. Đã lấy chức danh của vị trí gần nhất: bạn sửa lại nếu muốn ứng tuyển vị trí khác.",
    });
  if (catalogs.fieldIds.length)
    notes.push({
      where: "Lĩnh vực",
      text: "Lĩnh vực được gợi ý theo chức danh và kỹ năng, không có sẵn trong tệp. Bạn chọn lại nếu chưa đúng.",
    });
  if (!cv.fullName) notes.push({ where: "Liên hệ", text: "Chưa nhận ra họ tên." });
  if (!cv.phone) notes.push({ where: "Liên hệ", text: "Chưa nhận ra số điện thoại." });
  if (!cv.experience.length && cv.sections.includes("experience"))
    notes.push({
      where: "Kinh nghiệm",
      text: "Có mục kinh nghiệm nhưng chưa tách được từng vị trí (thiếu khoảng thời gian).",
    });
  return {
    draft: {
      fullName: cv.fullName,
      workEmail: cv.email,
      phone: cv.phone,
      city: cv.city,
      birthYear: year(cv.birthYear),
      targetTitle: cv.targetTitle,
      fieldIds: catalogs.fieldIds,
      links: cv.links,
      education,
      experience,
      projects: cv.projects.map((p) => ({ ...p, bulletsText: p.bullets.join("\n"), skillsText: "" })),
      skills: cv.skills,
      languages: cv.languages,
      certificates: cv.certificates.map((c) => ({ name: c.name, issuer: c.issuer, year: year(c.year) })),
      activities: cv.activities.map((a) => ({ name: a.name, role: a.role, bulletsText: a.bullets.join("\n") })),
    },
    notes: notes.slice(0, 14),
  };
}

/** Số mục đọc được ở từng phần, để báo cho ứng viên biết tệp đã cho ra những gì. */
export function draftCounts(d: ProfileDraft): Array<{ label: string; count: number }> {
  const contact = [d.fullName, d.workEmail, d.phone, d.city].filter(Boolean).length;
  return [
    { label: "Liên hệ", count: contact },
    { label: "Chức danh", count: d.targetTitle ? 1 : 0 },
    { label: "Kinh nghiệm", count: d.experience.length },
    { label: "Học vấn", count: d.education.length },
    { label: "Kỹ năng", count: d.skills.length },
    { label: "Ngoại ngữ", count: d.languages.length },
    { label: "Chứng chỉ", count: d.certificates.length },
    { label: "Dự án", count: d.projects.length },
    { label: "Hoạt động", count: d.activities.length },
  ];
}

export const draftIsEmpty = (d: ProfileDraft) => draftCounts(d).every((c) => c.count === 0);

export type MergeMode = "fill" | "replace";

// Dòng "trống" là dòng ứng viên vừa bấm Thêm mà chưa gõ gì: danh sách chỉ có dòng trống được coi là chưa có nội dung.
// Xét mọi ô chữ của dòng (kể cả ô không có trong bản nháp như GPA) để không ghi đè thứ ứng viên đang gõ.
const filled = (item: object) =>
  Object.values(item).some((x) => (typeof x === "string" ? x.trim() !== "" : x === true));
const allBlank = (items: object[]) => !items.some(filled);

/**
 * Ghép bản nháp vào form. "fill": chỉ điền ô và danh sách đang trống, giữ mọi thứ ứng viên đã nhập.
 * "replace": phần nào tệp có dữ liệu thì thay, phần tệp không có thì giữ nguyên (không xoá dữ liệu vì tệp thiếu).
 * Kỹ năng luôn gộp, không trùng (kể cả khi thay: kỹ năng ứng viên tự thêm không bị mất).
 */
export function mergeDraft<T extends ProfileDraft>(current: T, draft: ProfileDraft, mode: MergeMode): T {
  const text = (cur: string, next: string) => (next && (mode === "replace" || !cur.trim()) ? next : cur);
  const list = <I>(cur: I[], next: I[], empty: boolean) => (next.length && (mode === "replace" || empty) ? next : cur);
  const skills = [...current.skills];
  for (const s of draft.skills) {
    if (skills.length >= 40) break;
    if (!skills.some((x) => x.toLowerCase() === s.toLowerCase())) skills.push(s);
  }
  return {
    ...current,
    fullName: text(current.fullName, draft.fullName),
    workEmail: text(current.workEmail, draft.workEmail),
    phone: text(current.phone, draft.phone),
    city: text(current.city, draft.city),
    birthYear: text(current.birthYear, draft.birthYear),
    targetTitle: text(current.targetTitle, draft.targetTitle),
    // Lĩnh vực trong bản nháp chỉ là gợi ý theo từ khoá: không bao giờ ghi đè lĩnh vực ứng viên đã chọn
    fieldIds: current.fieldIds.length ? current.fieldIds : draft.fieldIds,
    links: {
      linkedin: text(current.links.linkedin, draft.links.linkedin),
      portfolio: text(current.links.portfolio, draft.links.portfolio),
      github: text(current.links.github, draft.links.github),
    },
    education: list(current.education, draft.education, allBlank(current.education)),
    experience: list(current.experience, draft.experience, allBlank(current.experience)),
    projects: list(current.projects, draft.projects, allBlank(current.projects)),
    skills,
    languages: list(current.languages, draft.languages, allBlank(current.languages)),
    certificates: list(current.certificates, draft.certificates, allBlank(current.certificates)),
    activities: list(current.activities, draft.activities, allBlank(current.activities)),
  };
}

/** Form đã có nội dung do ứng viên nhập (ngoài họ tên và email lấy sẵn từ tài khoản); dòng vừa thêm mà chưa gõ không tính. */
export function draftHasContent(d: ProfileDraft): boolean {
  return Boolean(
    d.phone.trim() ||
    d.targetTitle.trim() ||
    d.skills.length ||
    !allBlank(d.education) ||
    !allBlank(d.experience) ||
    !allBlank(d.projects) ||
    !allBlank(d.languages) ||
    !allBlank(d.certificates) ||
    !allBlank(d.activities),
  );
}

const PARTS: Array<[string, (d: ProfileDraft) => unknown]> = [
  ["Liên hệ", (d) => [d.fullName, d.workEmail, d.phone, d.city, d.birthYear, d.links]],
  ["Chức danh", (d) => d.targetTitle],
  ["Lĩnh vực", (d) => d.fieldIds],
  ["Học vấn", (d) => d.education],
  ["Kinh nghiệm", (d) => d.experience],
  ["Dự án", (d) => d.projects],
  ["Kỹ năng", (d) => d.skills],
  ["Ngoại ngữ", (d) => d.languages],
  ["Chứng chỉ", (d) => d.certificates],
  ["Hoạt động", (d) => d.activities],
];

/** Tên các phần của form khác nhau giữa hai bản, để báo cho ứng viên biết lần điền vừa rồi đã đổi những gì. */
export function draftChanges(before: ProfileDraft, after: ProfileDraft): string[] {
  return PARTS.filter(([, pick]) => JSON.stringify(pick(before)) !== JSON.stringify(pick(after))).map(
    ([label]) => label,
  );
}
