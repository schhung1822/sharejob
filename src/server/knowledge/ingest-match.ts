/**
 * Logic thuần (không DB) cho nhập liệu tri thức bằng AI:
 * - dựng taxonomy / gợi ý gửi AI (chỉ tên + slug),
 * - chuẩn hoá output AI → kế hoạch bản nháp (khớp ngành/vị trí/công ty theo slug, tên không dấu, alias;
 *   liên kết tiêu chí/bố cục với vị trí/công ty mới trong cùng lô bằng khoá tạm "role:<slug>"),
 * - gộp dữ liệu AI vào bản đang có khi cập nhật, so sánh từng trường, sắp thứ tự duyệt theo phụ thuộc.
 * Không chứa dữ liệu ứng viên.
 */
import type {
  ExtractedCompany,
  ExtractedCriteria,
  ExtractedGuideline,
  ExtractedRole,
  KnowledgeExtract,
} from "@/server/ai/schemas";
import {
  CRITERION_KIND_LABELS,
  NATIONWIDE_LABEL,
  SECTION_LABELS_VI,
  SENIORITIES,
  SENIORITY_LABELS,
  type KnowledgeEntityType,
  type Seniority,
} from "./schema";
import { redact } from "@/lib/redact";
import { foldVi, slugify } from "@/lib/utils";
import { lintCriterion, lintSampleLine } from "./lint";

/* ---------------- Nhãn dùng chung (server + form Admin) ---------------- */

export const SOURCE_KINDS = ["official", "news", "review", "internal"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];
export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  official: "Chính thức của công ty",
  news: "Báo chí",
  review: "Đánh giá - review",
  internal: "Nội bộ",
};

export const SOURCE_INPUT_LABELS = { text: "Dán văn bản", file: "Tải file", image: "Ảnh chụp" } as const;
export type SourceInput = keyof typeof SOURCE_INPUT_LABELS;

/** Ô xác nhận bắt buộc khi gửi nguồn. */
export const SOURCE_RIGHTS_TEXT =
  "Nguồn này công khai hoặc tôi có quyền sử dụng; việc dùng không trái điều khoản của trang nguồn; không phải CV/hồ sơ ứng viên hay dữ liệu cá nhân.";

export const MIN_SOURCE_CHARS = 100;

/* ---------------- Chặn dữ liệu cá nhân trong nguồn (CLAUDE.md §0) ---------------- */

export const CANDIDATE_CV_MESSAGE =
  "Nội dung giống CV/hồ sơ cá nhân. Không gửi CV hay dữ liệu cá nhân của ứng viên lên AI - chỉ dùng tài liệu về ngành, vị trí, công ty.";

/** Bỏ dấu + thường, giữ dấu câu (để nhận "[email]" đã che). */
const fold = foldVi;

const phrase = (p: string) => new RegExp(`(?<![a-z0-9])${p.replace(/ /g, "\\s+")}(?![a-z0-9])`);

const CV_SIGNALS = [
  "ho va ten",
  "ngay sinh",
  "date of birth",
  "curriculum vitae",
  "muc tieu nghe nghiep",
  "career objective",
  "thong tin ca nhan",
  "personal information",
].map(phrase);
const EDUCATION = [phrase("hoc van"), phrase("education")];
const EXPERIENCE = [phrase("kinh nghiem lam viec"), phrase("work experience")];
const CONTACT = [
  /\[email\]/,
  /\[so dien thoai\]/,
  /\[lien ket ca nhan\]/,
  phrase("dia chi"),
  /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/,
  /(?<!\d)(?:\+?84|0)\d{9,10}(?!\d)/,
];

/** Dấu hiệu tin tuyển dụng (CV hiếm khi có ≥ 2 cụm này). */
const JD_MARKERS = [
  "mo ta cong viec",
  "yeu cau cong viec",
  "yeu cau ung vien",
  "quyen loi",
  "phuc loi",
  "cach thuc ung tuyen",
  "job description",
  "requirements",
  "responsibilities",
  "benefits",
  "how to apply",
].map(phrase);

/**
 * Tiêu đề mục điển hình của CV - chỉ tính khi đứng THÀNH DÒNG RIÊNG (vd "KINH NGHIỆM", "EDUCATION"),
 * không tính khi nằm trong câu ("Yêu cầu: 2 năm kinh nghiệm, học vấn đại học" của tin tuyển dụng).
 */
const CV_HEADINGS: Record<string, string[]> = {
  education: ["hoc van", "trinh do hoc van", "education", "academic background"],
  experience: [
    "kinh nghiem",
    "kinh nghiem lam viec",
    "qua trinh cong tac",
    "experience",
    "work experience",
    "professional experience",
    "employment history",
    "work history",
  ],
  skills: ["ky nang", "skills", "technical skills"],
  objective: ["muc tieu", "muc tieu nghe nghiep", "objective", "summary", "profile", "about me", "gioi thieu ban than"],
  certificates: ["chung chi", "certificates", "certifications"],
  projects: ["du an", "projects"],
  activities: ["hoat dong", "activities"],
  references: ["nguoi tham chieu", "references"],
  hobbies: ["so thich", "hobbies", "interests"],
  languages: ["ngoai ngu", "languages"],
};
const HEADING_LOOKUP = new Map(
  Object.entries(CV_HEADINGS).flatMap(([cat, list]) => list.map((h) => [h, cat] as const)),
);

/** Các nhóm tiêu đề mục CV xuất hiện thành dòng riêng. */
function cvHeadingGroups(folded: string): Set<string> {
  const found = new Set<string>();
  for (const raw of folded.split("\n")) {
    const line = raw
      .replace(/^[\s#*>\-•·.\d)]+/, "")
      .replace(/[\s:*_|]+$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!line || line.length > 40) continue;
    const cat = HEADING_LOOKUP.get(line);
    if (cat) found.add(cat);
  }
  return found;
}

/**
 * Văn bản có giống CV / hồ sơ cá nhân của ứng viên không (chặn trước khi lưu và trước khi gửi AI).
 * CV khi:
 * - ≥ 2 dấu hiệu (Họ và tên, Ngày sinh, Curriculum Vitae, Mục tiêu nghề nghiệp, Thông tin cá nhân...); hoặc
 * - có Học vấn + Kinh nghiệm làm việc + thông tin liên hệ (đã che) / Địa chỉ; hoặc
 * - có thông tin liên hệ + các tiêu đề mục CV đứng thành dòng riêng (Học vấn + Kinh nghiệm, hoặc ≥ 3 nhóm:
 *   Kỹ năng, Mục tiêu, Dự án, Chứng chỉ, Sở thích...) và không mang dáng tin tuyển dụng (Mô tả công việc,
 *   Quyền lợi, Requirements, Benefits...).
 * Bài hướng dẫn bố cục CV (tiêu đề mục nhưng không có liên hệ) không bị chặn.
 */
export function looksLikeCandidateCv(text: string): boolean {
  const t = fold(text);
  const signals = CV_SIGNALS.filter((re) => re.test(t)).length;
  if (signals >= 2) return true;
  const contact = CONTACT.some((re) => re.test(t));
  if (!contact) return false;
  if (EDUCATION.some((re) => re.test(t)) && EXPERIENCE.some((re) => re.test(t))) return true;
  if (JD_MARKERS.filter((re) => re.test(t)).length >= 2) return false;
  const groups = cvHeadingGroups(t);
  return (groups.has("education") && groups.has("experience")) || groups.size >= 3;
}

const ALWAYS_PERSONAL_HOSTS = new Set([
  "zalo.me",
  "t.me",
  "telegram.me",
  "instagram.com",
  "x.com",
  "twitter.com",
  "drive.google.com",
  "docs.google.com",
]);

/**
 * Link trỏ tới trang/tài liệu của cá nhân (hồ sơ mạng xã hội, file Drive/Docs, CV trên trang việc làm)
 * hoặc chứa email/SĐT. Không chắc thì coi là cá nhân (chặn). Không dùng luật số giấy tờ (tránh nhầm mã tin 12 số).
 */
export function isPersonalProfileUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return true;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return true;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    /* giữ nguyên */
  }
  if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(decoded)) return true;
  if (/(?<![\d])(?:\+?84|0)\d{9,10}(?![\d])/.test(decoded)) return true;

  const host = url.hostname.toLowerCase().replace(/^(www|m|mobile|vn)\./, "");
  const segs = url.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => s.toLowerCase());
  const first = segs[0] ?? "";
  if (ALWAYS_PERSONAL_HOSTS.has(host)) return true;
  if (host === "linkedin.com") return first === "in" || first === "pub";
  if (host === "facebook.com" || host === "fb.com" || host === "fb.me")
    return !segs.some((s) => s === "careers" || s === "jobs");
  if (host === "tiktok.com" || host === "medium.com") return first.startsWith("@");
  if (host === "youtube.com") return first.startsWith("@") || ["c", "channel", "user"].includes(first);
  if (host === "github.com") return segs.length === 1;
  if (host === "topcv.vn") return segs.some((s) => s.startsWith("xem-cv"));
  return false;
}

/** Bỏ query + fragment (thường chứa mã theo dõi / định danh người xem) trước khi lưu link nguồn. */
export function cleanSourceUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    u.search = "";
    u.hash = "";
    return u.toString();
  } catch {
    return "";
  }
}

export function urlHostname(raw: string): string | null {
  try {
    return new URL(raw.trim()).hostname.replace(/^www\./, "") || null;
  } catch {
    return null;
  }
}

/* "anh Nguyễn Văn A", "Ms. Lan Anh"... (kính ngữ + 2-4 từ viết hoa) */
const HONORIFIC_NAME =
  /(?<!\p{L})(?:[Aa]nh|[Cc]hị|[Ôô]ng|[Bb]à|M(?:r|s|rs)\.?)\s+\p{Lu}\p{Ll}*(?:\s+\p{Lu}\p{Ll}*){1,3}/u;

function collectStrings(v: unknown, out: string[]): void {
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) for (const x of v) collectStrings(x, out);
  else if (v && typeof v === "object") for (const x of Object.values(v)) collectStrings(x, out);
}

/**
 * Bản nháp có dấu hiệu dữ liệu cá nhân (thông tin liên hệ, số giấy tờ, kính ngữ + họ tên)? Dùng để KHÔNG tự xuất bản.
 */
export function hasPersonalData(entity: Record<string, unknown>): boolean {
  const parts: string[] = [];
  collectStrings(entity, parts);
  const text = parts.join("\n").normalize("NFC");
  return redact(text).count > 0 || HONORIFIC_NAME.test(text);
}

/* ---------------- Chuẩn hoá chuỗi ---------------- */

/** Khoá so khớp: không dấu, thường, chỉ chữ/số và khoảng trắng (giống `nameKey` trong write.ts). */
export function vnKey(s: string): string {
  return foldVi(s)
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function vnSlug(s: string): string {
  return slugify(s, 80);
}

/* ---------------- Kiểu dữ liệu ---------------- */

export type TaxField = { id: string; slug: string; name: string };
export type TaxRole = { id: string; slug: string; name: string; aliases: string[]; fieldId: string };
export type TaxCompany = { id: string; slug: string; name: string; aliases: string[]; fieldId?: string | null };
/** Tỉnh/thành đang dùng (aliases: tên tỉnh cũ đã sáp nhập, viết tắt). */
export type TaxProvince = { id: string; slug: string; name: string; aliases: string[]; isRemote?: boolean };
export type Taxonomy = { fields: TaxField[]; roles: TaxRole[]; companies: TaxCompany[]; provinces?: TaxProvince[] };

/** Gợi ý của biên tập viên khi gửi nguồn (lưu ở KnowledgeSource.hint). */
export type SourceHint = {
  fieldId?: string | null;
  roleId?: string | null;
  companyId?: string | null;
  /** Nơi làm việc của nguồn (VD tin tuyển dụng ở Hà Nội). */
  provinceId?: string | null;
  types?: KnowledgeEntityType[];
  note?: string | null;
};

export type DraftRefs = { role?: string; company?: string };

/** Nội dung cột `KnowledgeDraft.data`. */
export type DraftPayload = {
  /** Dữ liệu dạng form (đầu vào của save* trong write.ts). */
  entity: Record<string, unknown>;
  /** Khoá tạm của vị trí/công ty trong lô: "role:<slug>" / "company:<slug>". */
  key?: string;
  /** Tiêu chí/bố cục trỏ tới vị trí/công ty mới trong cùng lô (chưa có id). */
  refs?: DraftRefs;
  /** Tên hiển thị của tham chiếu trong lô. */
  refNames?: DraftRefs;
  /** Lưu ý cho người duyệt (tiếng Việt). */
  warnings?: string[];
};

export type PlannedDraft = {
  entityType: KnowledgeEntityType;
  title: string;
  /** Vị trí/công ty khớp bản có sẵn (theo taxonomy). */
  matchId?: string;
  payload: DraftPayload;
};

const ENTITY_ORDER: Record<string, number> = { role: 0, company: 1, criteria: 2, guideline: 3 };

/* ---------------- Taxonomy & gợi ý gửi AI ---------------- */

const MAX_TAX_ROLES = 400;
const MAX_TAX_COMPANIES = 300;
const clean = (s: string) => s.replace(/[|;\n\r]+/g, " ").trim();

/**
 * Danh mục gửi AI: CHỈ slug + tên (+ slug ngành của vị trí; tên gọi khác của tỉnh/thành để AI nhận ra tên cũ).
 * Dòng PROVINCES nằm trong {{taxonomy}} nên prompt cũ admin đã sửa vẫn nhận được danh sách tỉnh.
 */
export function taxonomyText(tax: Taxonomy): string {
  const fieldSlug = new Map(tax.fields.map((f) => [f.id, f.slug]));
  const roles = tax.roles.slice(0, MAX_TAX_ROLES);
  const companies = tax.companies.slice(0, MAX_TAX_COMPANIES);
  const provinces = tax.provinces ?? [];
  return [
    `FIELDS (slug|name): ${tax.fields.map((f) => `${f.slug}|${clean(f.name)}`).join("; ") || "-"}`,
    `ROLES (slug|name|field): ${roles.map((r) => `${r.slug}|${clean(r.name)}|${fieldSlug.get(r.fieldId) ?? ""}`).join("; ") || "-"}`,
    `COMPANIES (slug|name): ${companies.map((c) => `${c.slug}|${clean(c.name)}`).join("; ") || "-"}`,
    `PROVINCES (slug|name|aliases, "" = nationwide): ${
      provinces
        .map((p) => `${p.slug}|${clean(p.name)}|${p.aliases.map((a) => clean(a).replace(/,/g, " ")).join(", ")}`)
        .join("; ") || "-"
    }`,
  ].join("\n");
}

const TYPE_EN: Record<KnowledgeEntityType, string> = {
  role: "roles",
  company: "companies",
  criteria: "criteria",
  guideline: "guidelines",
};

/** Gợi ý của biên tập viên → 1 dòng tiếng Anh gọn cho prompt. */
export function hintText(hint: SourceHint, tax: Taxonomy): string {
  const parts: string[] = [];
  const field = hint.fieldId ? tax.fields.find((f) => f.id === hint.fieldId) : undefined;
  const role = hint.roleId ? tax.roles.find((r) => r.id === hint.roleId) : undefined;
  const company = hint.companyId ? tax.companies.find((c) => c.id === hint.companyId) : undefined;
  const province = hint.provinceId ? tax.provinces?.find((p) => p.id === hint.provinceId) : undefined;
  if (field) parts.push(`field=${field.slug}`);
  if (role) parts.push(`role=${role.slug}`);
  if (company) parts.push(`company=${company.slug}`);
  if (province) parts.push(`location=${province.slug}`);
  if (hint.types?.length) parts.push(`extract only: ${hint.types.map((t) => TYPE_EN[t]).join(", ")}`);
  if (hint.note?.trim()) parts.push(`note: ${clean(hint.note).slice(0, 500)}`);
  return parts.join(" · ") || "none";
}

/* ---------------- So khớp ---------------- */

/** Ngành theo slug hoặc tên (chỉ ngành có trong danh mục, không tạo ngành mới). */
export function matchField(ref: string, fields: TaxField[]): string | null {
  const r = ref.trim();
  if (!r) return null;
  const lower = r.toLowerCase();
  const key = vnKey(r);
  const hit =
    fields.find((f) => f.slug === lower) ??
    fields.find((f) => vnKey(f.slug) === key) ??
    fields.find((f) => vnKey(f.name) === key);
  return hit?.id ?? null;
}

function keysOf(c: { name: string; slug?: string; aliases?: string[] }): Set<string> {
  return new Set([c.name, c.slug ?? "", ...(c.aliases ?? [])].map(vnKey).filter(Boolean));
}

/**
 * Tìm vị trí/công ty có sẵn trùng tên/slug/alias (không dấu). Ưu tiên cùng ngành khi có `preferFieldId`.
 */
export function matchNamed<
  T extends { id: string; slug: string; name: string; aliases: string[]; fieldId?: string | null },
>(candidate: { name: string; slug?: string; aliases?: string[] }, list: T[], preferFieldId?: string | null): T | null {
  const keys = keysOf(candidate);
  if (!keys.size) return null;
  const hits = list.filter((x) => {
    const own = keysOf(x);
    for (const k of keys) if (own.has(k)) return true;
    return false;
  });
  if (!hits.length) return null;
  // Khớp tên chính xác trước, rồi cùng ngành.
  const main = vnKey(candidate.name);
  const rank = (x: T) =>
    (vnKey(x.name) === main ? 0 : 2) + (preferFieldId && x.fieldId && x.fieldId !== preferFieldId ? 1 : 0);
  return [...hits].sort((a, b) => rank(a) - rank(b))[0];
}

/* ---------------- Nơi làm việc (tỉnh/thành) ---------------- */

/** Cụm từ nghĩa là "không giới hạn nơi làm việc" → Toàn quốc (provinceId = null). */
const NATIONWIDE_KEYS = new Set([
  "toan quoc",
  "ca nuoc",
  "khap ca nuoc",
  "tren toan quoc",
  "nationwide",
  "viet nam",
  "vietnam",
  "vn",
  "all",
  "any",
  "nhieu tinh thanh",
  "nhieu noi",
]);

/** Khoá so khớp tỉnh: không dấu, bỏ tiền tố "TP.", "Thành phố", "Tỉnh". */
export function provinceKey(s: string): string {
  return vnKey(s)
    .replace(/^(?:thanh pho|tp|tinh|t p)\s+/, "")
    .trim();
}

export type ProvinceMatch =
  { kind: "province"; id: string; name: string } | { kind: "nationwide" } | { kind: "unknown"; ref: string };

/**
 * Chuẩn hoá tên nơi làm việc (AI trả về / người dùng gõ) về tỉnh/thành trong danh mục:
 * - rỗng hoặc "Toàn quốc", "cả nước", "nationwide"... → Toàn quốc;
 * - khớp slug, tên, tên gọi khác (tên tỉnh cũ đã sáp nhập: "Bình Dương" → TP. Hồ Chí Minh; viết tắt "HCM", "HN");
 * - không khớp đúng: tìm tên tỉnh (≥ 3 ký tự) nằm trong chuỗi ("Quận 1, TP.HCM") - đúng 1 tỉnh thì nhận;
 * - còn lại → unknown (người gọi đặt Toàn quốc + cảnh báo).
 */
export function matchProvince(ref: string, provinces: TaxProvince[]): ProvinceMatch {
  const raw = ref.trim();
  if (!raw) return { kind: "nationwide" };
  const full = vnKey(raw);
  if (!full || NATIONWIDE_KEYS.has(full)) return { kind: "nationwide" };
  const key = provinceKey(raw);
  const lower = raw.toLowerCase();
  const keysOfP = (p: TaxProvince) =>
    [p.name, ...p.aliases]
      .map(provinceKey)
      .concat(vnKey(p.slug))
      .filter((k) => k.length > 0);
  const hit =
    provinces.find((p) => p.slug === lower) ?? provinces.find((p) => keysOfP(p).some((k) => k === key || k === full));
  if (hit) return { kind: "province", id: hit.id, name: hit.name };
  // Chuỗi dài hơn tên tỉnh: tìm theo từ nguyên vẹn.
  const padded = ` ${full} `;
  const found = provinces.filter((p) => keysOfP(p).some((k) => k.length >= 3 && padded.includes(` ${k} `)));
  if (found.length === 1) return { kind: "province", id: found[0].id, name: found[0].name };
  return { kind: "unknown", ref: raw.slice(0, 80) };
}

/** Nhiều nơi làm việc (công ty): bỏ trùng, bỏ "Toàn quốc", gom tên không nhận ra. */
export function matchProvinces(refs: string[], provinces: TaxProvince[]): { ids: string[]; unknown: string[] } {
  const ids: string[] = [];
  const unknown: string[] = [];
  for (const r of refs) {
    const m = matchProvince(r, provinces);
    if (m.kind === "province" && !ids.includes(m.id)) ids.push(m.id);
    else if (m.kind === "unknown") unknown.push(m.ref);
  }
  return { ids, unknown };
}

/* ---------------- Chuẩn hoá output AI → kế hoạch bản nháp ---------------- */

export type PlanContext = Taxonomy & {
  hint: SourceHint;
  /** Nguồn của KnowledgeSource: dùng làm nguồn tham khảo mặc định cho bản nháp công ty. */
  source?: { title: string; url?: string | null };
};

type BatchItem = { key: string; name: string; keys: Set<string>; matchId?: string; fieldId?: string };
type Resolved = { id?: string; ref?: string; name: string; fieldId?: string };

const uniqBy = <T>(arr: T[], key: (x: T) => string) => {
  const seen = new Set<string>();
  return arr.filter((x) => {
    const k = key(x);
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

const isSeniority = (s: string): s is Seniority => (SENIORITIES as readonly string[]).includes(s);
const isUrl = (s: string) => /^https?:\/\/[^\s/[\]]+\.[^\s[\]]+$/i.test(s.trim());

/** Câu mẫu bị loại: có số liệu/năm/% hoặc không có chỗ trống hợp lệ (không bịa dữ kiện). */
const BLOCKING_SAMPLE_CODES = new Set([
  "percent",
  "year",
  "number",
  "bad_placeholder",
  "no_placeholder",
  "proper_noun",
]);

export function planDrafts(out: KnowledgeExtract, ctx: PlanContext): PlannedDraft[] {
  const result: PlannedDraft[] = [];
  const batchRoles: BatchItem[] = [];
  const batchCompanies: BatchItem[] = [];
  const provinces = ctx.provinces ?? [];

  /* Vị trí */
  for (const r of uniqBy(out.roles, (x: ExtractedRole) => vnKey(x.name))) {
    const warnings: string[] = [];
    const fieldId = matchField(r.field, ctx.fields) ?? ctx.hint.fieldId ?? "";
    const aliases = uniqBy(r.aliases, vnKey).filter((a) => vnKey(a) !== vnKey(r.name));
    const match = matchNamed({ name: r.name, aliases }, ctx.roles, fieldId || null);
    if (!fieldId && !match) warnings.push("Chưa xác định được ngành - bạn chọn ngành trước khi duyệt.");
    const key = `role:${vnSlug(r.name)}`;
    batchRoles.push({
      key,
      name: r.name,
      keys: keysOf({ name: r.name, aliases }),
      matchId: match?.id,
      fieldId: match?.fieldId ?? (fieldId || undefined),
    });
    result.push({
      entityType: "role",
      title: r.name,
      matchId: match?.id,
      payload: {
        key,
        warnings,
        entity: {
          fieldId: fieldId || match?.fieldId || "",
          name: r.name,
          aliases,
          summary: r.summary || null,
          levels: r.levels.map((l) => l.toLowerCase()).filter(isSeniority),
          keywords: r.keywords,
        },
      },
    });
  }

  /* Công ty */
  for (const c of uniqBy(out.companies, (x: ExtractedCompany) => vnKey(x.name))) {
    const warnings: string[] = [];
    const aliases = uniqBy(c.aliases, vnKey).filter((a) => vnKey(a) !== vnKey(c.name));
    const match = matchNamed({ name: c.name, aliases }, ctx.companies);
    const key = `company:${vnSlug(c.name)}`;
    const companyField = matchField(c.field, ctx.fields) ?? ctx.hint.fieldId ?? "";
    batchCompanies.push({
      key,
      name: c.name,
      keys: keysOf({ name: c.name, aliases }),
      matchId: match?.id,
      fieldId: match?.fieldId || companyField || undefined,
    });
    const url =
      ctx.source?.url && isUrl(ctx.source.url) && !isPersonalProfileUrl(ctx.source.url)
        ? cleanSourceUrl(ctx.source.url)
        : "";
    if (!url) warnings.push("Chưa có nguồn tham khảo có link - cần ít nhất 1 link nguồn để xuất bản công ty.");
    const locations = matchProvinces(c.locations, provinces);
    if (!locations.ids.length && ctx.hint.provinceId && provinces.some((p) => p.id === ctx.hint.provinceId))
      locations.ids.push(ctx.hint.provinceId);
    if (locations.unknown.length)
      warnings.push(`Không nhận ra nơi làm việc: ${locations.unknown.join(", ")} - đã bỏ qua, bạn chọn lại nếu cần.`);
    result.push({
      entityType: "company",
      title: c.name,
      matchId: match?.id,
      payload: {
        key,
        warnings,
        entity: {
          name: c.name,
          aliases,
          fieldId: companyField,
          website:
            isUrl(c.website) && !isPersonalProfileUrl(c.website) ? cleanSourceUrl(c.website).replace(/\/$/, "") : "",
          size: c.size || null,
          overview: c.overview || null,
          culture: c.culture || null,
          hiringProcess: c.hiringProcess || null,
          notes: c.notes || null,
          sources: url ? [{ label: (urlHostname(url) ?? "Nguồn tham khảo").slice(0, 120), url }] : [],
          provinceIds: locations.ids,
        },
      },
    });
  }

  const fromBatch = (b: BatchItem): Resolved =>
    b.matchId ? { id: b.matchId, name: b.name, fieldId: b.fieldId } : { ref: b.key, name: b.name, fieldId: b.fieldId };

  const resolveRole = (ref: string): Resolved | null => {
    const key = vnKey(ref);
    if (!key) return null;
    const b = batchRoles.find((x) => x.keys.has(key) || x.key === `role:${vnSlug(ref)}`);
    if (b) return fromBatch(b);
    const lower = ref.trim().toLowerCase();
    const hit = ctx.roles.find((x) => x.slug === lower) ?? matchNamed({ name: ref }, ctx.roles);
    return hit ? { id: hit.id, name: hit.name, fieldId: hit.fieldId } : null;
  };
  const resolveCompany = (ref: string): Resolved | null => {
    const key = vnKey(ref);
    if (!key) return null;
    const b = batchCompanies.find((x) => x.keys.has(key) || x.key === `company:${vnSlug(ref)}`);
    if (b) return fromBatch(b);
    const lower = ref.trim().toLowerCase();
    const hit = ctx.companies.find((x) => x.slug === lower) ?? matchNamed({ name: ref }, ctx.companies);
    return hit ? { id: hit.id, name: hit.name, fieldId: hit.fieldId ?? undefined } : null;
  };
  const hintRole = (): Resolved | null => {
    const r = ctx.hint.roleId ? ctx.roles.find((x) => x.id === ctx.hint.roleId) : undefined;
    return r ? { id: r.id, name: r.name, fieldId: r.fieldId } : null;
  };
  const hintCompany = (): Resolved | null => {
    const c = ctx.hint.companyId ? ctx.companies.find((x) => x.id === ctx.hint.companyId) : undefined;
    return c ? { id: c.id, name: c.name, fieldId: c.fieldId ?? undefined } : null;
  };

  /* Tiêu chí */
  for (const c of out.criteria as ExtractedCriteria[]) {
    const warnings: string[] = [];
    // Mức AI chọn quyết định đối tượng: "field" = chỉ ngành; "role" = ngành + vị trí;
    // "company" = ngành + công ty (+ vị trí nếu AI nêu). Ngành luôn bắt buộc.
    const level = c.scope ?? "role";
    const refs: DraftRefs = {};
    const refNames: DraftRefs = {};
    let roleId = "";
    let companyId = "";

    let role: Resolved | null = null;
    if (level !== "field") {
      role =
        (c.role ? resolveRole(c.role) : null) ??
        (level === "role" ? (hintRole() ?? (batchRoles.length === 1 ? fromBatch(batchRoles[0]) : null)) : null);
      if (role?.id) roleId = role.id;
      else if (role?.ref) {
        refs.role = role.ref;
        refNames.role = role.name;
      } else if (level === "role")
        warnings.push("Chưa xác định được vị trí áp dụng - bạn chọn vị trí trước khi duyệt.");
    }
    let company: Resolved | null = null;
    if (level === "company") {
      company =
        resolveCompany(c.company) ??
        hintCompany() ??
        (batchCompanies.length === 1 ? fromBatch(batchCompanies[0]) : null);
      if (company?.id) companyId = company.id;
      else if (company?.ref) {
        refs.company = company.ref;
        refNames.company = company.name;
      } else warnings.push("Chưa xác định được công ty áp dụng - bạn chọn công ty trước khi duyệt.");
    }

    // Ngành: theo vị trí (vị trí phải thuộc ngành), rồi ngành AI nêu, rồi ngành của công ty, rồi gợi ý.
    const fieldId =
      role?.fieldId ||
      matchField(c.field, ctx.fields) ||
      (level === "field" && c.role ? resolveRole(c.role)?.fieldId : undefined) ||
      company?.fieldId ||
      ctx.hint.fieldId ||
      "";
    if (!fieldId) warnings.push("Chưa xác định được ngành áp dụng - bạn chọn ngành trước khi duyệt.");
    if (company?.fieldId && fieldId && company.fieldId !== fieldId)
      warnings.push(`Công ty "${company.name}" có ngành chính khác ngành của bộ tiêu chí - bạn kiểm tra lại.`);

    // Nơi làm việc: tên/slug tỉnh AI trả về → id; rỗng = Toàn quốc (hoặc theo gợi ý của nguồn).
    const loc = matchProvince(c.location, provinces);
    let provinceId = loc.kind === "province" ? loc.id : "";
    if (!c.location.trim() && ctx.hint.provinceId && provinces.some((p) => p.id === ctx.hint.provinceId))
      provinceId = ctx.hint.provinceId;
    if (loc.kind === "unknown")
      warnings.push(`Không nhận ra nơi làm việc "${loc.ref}" - đã đặt ${NATIONWIDE_LABEL}, bạn kiểm tra lại.`);

    const base = role?.name ?? ctx.fields.find((f) => f.id === fieldId)?.name ?? "";
    const targetName = [base, company?.name].filter(Boolean).join(" - ");

    // Lớp bảo vệ thứ 2 (prompt đã yêu cầu): bỏ tiêu chí phân biệt đối xử.
    let dropped = 0;
    const items = uniqBy(c.items, (it) => vnKey(it.label)).filter((it) => {
      const bad = lintCriterion(it).length > 0;
      if (bad) dropped++;
      return !bad;
    });
    if (dropped) warnings.push(`Đã bỏ ${dropped} tiêu chí có nội dung phân biệt đối xử.`);
    if (!items.length) continue;

    result.push({
      entityType: "criteria",
      title: c.title || (targetName ? `Tiêu chí tuyển ${targetName}` : "Tiêu chí tuyển dụng"),
      payload: {
        ...(refs.role || refs.company ? { refs, refNames } : {}),
        warnings,
        entity: {
          fieldId,
          roleId,
          companyId,
          provinceId,
          seniority: c.seniority,
          title: (c.title || (targetName ? `Tiêu chí tuyển ${targetName}` : "Tiêu chí tuyển dụng")).slice(0, 160),
          summary: c.summary || null,
          items: items.map((it) => ({
            label: it.label,
            description: it.description,
            importance: it.importance,
            kind: it.kind ?? "must",
            keywords: it.keywords,
            evidence: it.evidence,
          })),
          keywords: c.keywords,
        },
      },
    });
  }

  /* Bố cục CV */
  for (const g of out.guidelines as ExtractedGuideline[]) {
    const warnings: string[] = [];
    const refs: DraftRefs = {};
    const refNames: DraftRefs = {};
    let r: Resolved | null = g.role ? resolveRole(g.role) : null;
    let fieldId = matchField(g.field, ctx.fields) ?? "";
    if (!r && !fieldId) {
      r = hintRole();
      fieldId = r ? "" : (ctx.hint.fieldId ?? "");
    }
    if (r?.fieldId) fieldId = r.fieldId;
    let roleId = "";
    if (r?.id) roleId = r.id;
    else if (r?.ref) {
      refs.role = r.ref;
      refNames.role = r.name;
    }
    if (!roleId && !refs.role && !fieldId)
      warnings.push("Chưa xác định được ngành hoặc vị trí áp dụng - bạn chọn trước khi duyệt.");

    const samples = g.sampleLines.filter((l) => !lintSampleLine(l).some((w) => BLOCKING_SAMPLE_CODES.has(w.code)));
    if (samples.length < g.sampleLines.length)
      warnings.push(
        `Đã bỏ ${g.sampleLines.length - samples.length} câu mẫu chứa số liệu cụ thể hoặc thiếu chỗ trống {{bien}}.`,
      );

    const targetName = r?.name ?? ctx.fields.find((f) => f.id === fieldId)?.name ?? "";
    const title = (g.title || (targetName ? `Bố cục CV ${targetName}` : "Bố cục CV")).slice(0, 160);
    result.push({
      entityType: "guideline",
      title,
      payload: {
        ...(refs.role ? { refs, refNames } : {}),
        warnings,
        entity: {
          fieldId,
          roleId,
          seniority: g.seniority,
          title,
          summary: g.summary || null,
          pages: g.pages,
          sections: uniqBy(g.sections, (s) => s.key),
          tips: g.tips,
          pitfalls: g.pitfalls,
          sampleLines: samples,
          templateSlugs: [],
        },
      },
    });
  }

  return result;
}

/* ---------------- Gộp vào bản đang có (bản nháp "Cập nhật") ---------------- */

type Rec = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const union = (a: unknown, b: unknown, max: number) => uniqBy([...arr(a), ...arr(b)], vnKey).slice(0, max);
const pick = (incoming: unknown, existing: unknown) => str(incoming) || str(existing) || null;

/**
 * Dữ liệu AI chỉ phản ánh 1 nguồn: gộp vào bản đang có thay vì ghi đè (không làm mất nội dung cũ).
 * - Giữ tên, slug, đối tượng áp dụng, cấp bậc của bản cũ; tên AI khác thì thêm vào "tên gọi khác".
 * - Văn bản: AI có nội dung thì dùng bản AI, không thì giữ bản cũ.
 * - Danh sách: hợp nhất. Tiêu chí: cùng tên thì lấy bản AI, tiêu chí mới thêm vào cuối.
 */
export function mergeForUpdate(type: KnowledgeEntityType, existing: Rec, incoming: Rec): Rec {
  if (type === "role") {
    const extraName = vnKey(str(incoming.name)) !== vnKey(str(existing.name)) ? [str(incoming.name)] : [];
    return {
      ...existing,
      fieldId: str(existing.fieldId) || str(incoming.fieldId),
      aliases: union(existing.aliases, [...extraName, ...arr(incoming.aliases)], 20).filter(
        (a) => vnKey(a) !== vnKey(str(existing.name)),
      ),
      summary: pick(incoming.summary, existing.summary),
      levels: union(existing.levels, incoming.levels, SENIORITIES.length),
      keywords: union(existing.keywords, incoming.keywords, 40),
    };
  }
  if (type === "company") {
    const extraName = vnKey(str(incoming.name)) !== vnKey(str(existing.name)) ? [str(incoming.name)] : [];
    const sources = uniqBy(
      [
        ...(Array.isArray(existing.sources) ? existing.sources : []),
        ...(Array.isArray(incoming.sources) ? incoming.sources : []),
      ]
        .map((s) => (s && typeof s === "object" ? (s as Rec) : {}))
        .map((s) => ({ label: str(s.label), url: str(s.url) })),
      (s) => s.url || vnKey(s.label),
    ).slice(0, 10);
    return {
      ...existing,
      aliases: union(existing.aliases, [...extraName, ...arr(incoming.aliases)], 10).filter(
        (a) => vnKey(a) !== vnKey(str(existing.name)),
      ),
      fieldId: str(existing.fieldId) || str(incoming.fieldId) || null,
      website: str(existing.website) || str(incoming.website),
      size: pick(incoming.size, existing.size),
      overview: pick(incoming.overview, existing.overview),
      culture: pick(incoming.culture, existing.culture),
      hiringProcess: pick(incoming.hiringProcess, existing.hiringProcess),
      notes: pick(incoming.notes, existing.notes),
      sources,
      // Nơi làm việc: thêm tỉnh nguồn mới nêu, giữ tỉnh đã có.
      provinceIds: Array.from(new Set([...arr(existing.provinceIds), ...arr(incoming.provinceIds)])).slice(0, 40),
    };
  }
  if (type === "criteria") {
    const oldItems = Array.isArray(existing.items) ? (existing.items as Rec[]) : [];
    const newItems = Array.isArray(incoming.items) ? (incoming.items as Rec[]) : [];
    const byKey = new Map(newItems.map((it) => [vnKey(str(it.label)), it]));
    const merged = oldItems.map((it) => {
      const k = vnKey(str(it.label));
      const next = byKey.get(k);
      if (!next) return it;
      byKey.delete(k);
      return { ...it, ...next, label: it.label };
    });
    return {
      ...existing,
      summary: pick(incoming.summary, existing.summary),
      items: [...merged, ...byKey.values()].slice(0, 40),
      keywords: union(existing.keywords, incoming.keywords, 60),
    };
  }
  // guideline
  const oldSections = Array.isArray(existing.sections) ? (existing.sections as Rec[]) : [];
  const newSections = Array.isArray(incoming.sections) ? (incoming.sections as Rec[]) : [];
  const sections = newSections.length
    ? newSections.map((s) => {
        const old = oldSections.find((o) => o.key === s.key);
        return old ? { ...old, ...s, label: str(s.label) || str(old.label), tips: str(s.tips) || str(old.tips) } : s;
      })
    : oldSections;
  return {
    ...existing,
    summary: pick(incoming.summary, existing.summary),
    pages: typeof incoming.pages === "number" ? incoming.pages : existing.pages,
    sections,
    tips: union(existing.tips, incoming.tips, 20),
    pitfalls: union(existing.pitfalls, incoming.pitfalls, 20),
    sampleLines: union(existing.sampleLines, incoming.sampleLines, 20),
  };
}

/* ---------------- Thứ tự duyệt ---------------- */

/** Vị trí → công ty → tiêu chí → bố cục (tham chiếu luôn được duyệt trước); giữ thứ tự gốc trong cùng loại. */
export function sortForApproval<T extends { entityType: string }>(drafts: T[]): T[] {
  return drafts
    .map((d, i) => ({ d, i }))
    .sort((a, b) => (ENTITY_ORDER[a.d.entityType] ?? 9) - (ENTITY_ORDER[b.d.entityType] ?? 9) || a.i - b.i)
    .map((x) => x.d);
}

/* ---------------- Đọc payload ---------------- */

const asRec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const refsOf = (v: unknown): DraftRefs | undefined => {
  const r = asRec(v);
  const out: DraftRefs = {};
  if (str(r.role)) out.role = str(r.role);
  if (str(r.company)) out.company = str(r.company);
  return out.role || out.company ? out : undefined;
};

export function parseDraftPayload(data: unknown): DraftPayload {
  const d = asRec(data);
  return {
    entity: asRec(d.entity),
    key: str(d.key) || undefined,
    refs: refsOf(d.refs),
    refNames: refsOf(d.refNames),
    warnings: arr(d.warnings),
  };
}

/* ---------------- So sánh từng trường (bản đang có → bản nháp) ---------------- */

export type DiffRow = {
  key: string;
  label: string;
  before: string;
  after: string;
  /** Với danh sách: phần thêm / bớt. */
  added?: string[];
  removed?: string[];
};

export type NameLookup = {
  field: (id: string) => string;
  role: (id: string) => string;
  company: (id: string) => string;
  /** Tên tỉnh/thành theo id (không có = hiện id thô). */
  province?: (id: string) => string;
};

type Spec = { key: string; label: string; kind: "text" | "list"; get: (d: Rec, n: NameLookup) => string | string[] };

const t = (k: string) => (d: Rec) => str(d[k]);
const l = (k: string) => (d: Rec) => arr(d[k]);
const seniorityText = (v: unknown) =>
  isSeniority(str(v)) ? SENIORITY_LABELS[str(v) as Seniority] : str(v) ? str(v) : "Mọi cấp";
const provinceName = (id: string, n: NameLookup) => (n.province ? n.province(id) : id);

const SPECS: Record<KnowledgeEntityType, Spec[]> = {
  role: [
    { key: "name", label: "Tên vị trí", kind: "text", get: t("name") },
    { key: "fieldId", label: "Ngành", kind: "text", get: (d, n) => (str(d.fieldId) ? n.field(str(d.fieldId)) : "") },
    { key: "aliases", label: "Tên gọi khác", kind: "list", get: l("aliases") },
    { key: "levels", label: "Cấp bậc", kind: "list", get: (d) => arr(d.levels).map(seniorityText) },
    { key: "summary", label: "Mô tả ngắn", kind: "text", get: t("summary") },
    { key: "keywords", label: "Từ khoá", kind: "list", get: l("keywords") },
  ],
  company: [
    { key: "name", label: "Tên công ty", kind: "text", get: t("name") },
    { key: "aliases", label: "Tên gọi khác", kind: "list", get: l("aliases") },
    { key: "fieldId", label: "Ngành", kind: "text", get: (d, n) => (str(d.fieldId) ? n.field(str(d.fieldId)) : "") },
    { key: "website", label: "Website", kind: "text", get: t("website") },
    { key: "size", label: "Quy mô", kind: "text", get: t("size") },
    {
      key: "provinceIds",
      label: "Nơi làm việc",
      kind: "list",
      get: (d, n) => arr(d.provinceIds).map((id) => provinceName(id, n)),
    },
    { key: "overview", label: "Tổng quan", kind: "text", get: t("overview") },
    { key: "culture", label: "Văn hoá", kind: "text", get: t("culture") },
    { key: "hiringProcess", label: "Quy trình tuyển", kind: "text", get: t("hiringProcess") },
    { key: "notes", label: "Lưu ý khi ứng tuyển", kind: "text", get: t("notes") },
    {
      key: "sources",
      label: "Nguồn tham khảo",
      kind: "list",
      get: (d) =>
        (Array.isArray(d.sources) ? d.sources : [])
          .map(asRec)
          .map((s) => [str(s.label), str(s.url)].filter(Boolean).join(" - ")),
    },
  ],
  criteria: [
    {
      key: "target",
      label: "Áp dụng cho",
      kind: "text",
      // "Ngành · Vị trí · Công ty" - chỉ phần đã chọn (vị trí/công ty mới trong lô hiện ở màn duyệt).
      get: (d, n) =>
        [
          str(d.fieldId) ? n.field(str(d.fieldId)) : "",
          str(d.roleId) ? n.role(str(d.roleId)) : "",
          str(d.companyId) ? n.company(str(d.companyId)) : "",
        ]
          .filter(Boolean)
          .join(" · "),
    },
    {
      key: "provinceId",
      label: "Nơi làm việc",
      kind: "text",
      get: (d, n) => (str(d.provinceId) ? provinceName(str(d.provinceId), n) : NATIONWIDE_LABEL),
    },
    { key: "seniority", label: "Cấp bậc", kind: "text", get: (d) => seniorityText(d.seniority) },
    { key: "title", label: "Tiêu đề", kind: "text", get: t("title") },
    { key: "summary", label: "Tóm tắt", kind: "text", get: t("summary") },
    {
      key: "items",
      label: "Tiêu chí",
      kind: "list",
      get: (d) =>
        (Array.isArray(d.items) ? d.items : []).map(asRec).map((it) => {
          const kind = str(it.kind) as keyof typeof CRITERION_KIND_LABELS;
          return `${str(it.label)} · ${Number(it.importance) || 3} sao · ${CRITERION_KIND_LABELS[kind] ?? kind}`;
        }),
    },
    { key: "keywords", label: "Từ khoá chung", kind: "list", get: l("keywords") },
  ],
  guideline: [
    {
      key: "target",
      label: "Áp dụng cho",
      kind: "text",
      get: (d, n) =>
        str(d.roleId) ? `Vị trí: ${n.role(str(d.roleId))}` : str(d.fieldId) ? `Ngành: ${n.field(str(d.fieldId))}` : "",
    },
    { key: "seniority", label: "Cấp bậc", kind: "text", get: (d) => seniorityText(d.seniority) },
    { key: "title", label: "Tiêu đề", kind: "text", get: t("title") },
    { key: "summary", label: "Tóm tắt", kind: "text", get: t("summary") },
    { key: "pages", label: "Số trang", kind: "text", get: (d) => (d.pages ? `${Number(d.pages)} trang` : "") },
    {
      key: "sections",
      label: "Các mục",
      kind: "text",
      get: (d) =>
        (Array.isArray(d.sections) ? d.sections : [])
          .map(asRec)
          .map((s) => str(s.label) || SECTION_LABELS_VI[str(s.key) as keyof typeof SECTION_LABELS_VI] || str(s.key))
          .join(" → "),
    },
    { key: "tips", label: "Mẹo trình bày", kind: "list", get: l("tips") },
    { key: "pitfalls", label: "Lỗi cần tránh", kind: "list", get: l("pitfalls") },
    { key: "sampleLines", label: "Câu mẫu", kind: "list", get: l("sampleLines") },
  ],
};

/**
 * Xem nhanh bản nháp tạo mới: mọi trường có giá trị (kể cả giá trị mặc định như "Toàn quốc", "Mọi cấp"
 * để người duyệt thấy rõ nơi làm việc / cấp bậc áp dụng).
 */
export function previewEntity(type: KnowledgeEntityType, entity: Rec, names: NameLookup): DiffRow[] {
  const rows: DiffRow[] = [];
  for (const s of SPECS[type]) {
    const v = s.get(entity, names);
    if (s.kind === "list") {
      const list = v as string[];
      if (list.length) rows.push({ key: s.key, label: s.label, before: "", after: list.join(", "), added: list });
    } else if ((v as string).trim()) rows.push({ key: s.key, label: s.label, before: "", after: v as string });
  }
  return rows;
}

/** Các trường thay đổi giữa bản đang có và bản nháp (bỏ trường giống nhau). */
export function diffEntity(type: KnowledgeEntityType, before: Rec, after: Rec, names: NameLookup): DiffRow[] {
  const rows: DiffRow[] = [];
  for (const s of SPECS[type]) {
    const a = s.get(before, names);
    const b = s.get(after, names);
    if (s.kind === "list") {
      const aa = a as string[];
      const bb = b as string[];
      const ka = new Set(aa.map(vnKey));
      const kb = new Set(bb.map(vnKey));
      const added = bb.filter((x) => !ka.has(vnKey(x)));
      const removed = aa.filter((x) => !kb.has(vnKey(x)));
      if (added.length || removed.length)
        rows.push({ key: s.key, label: s.label, before: aa.join(", "), after: bb.join(", "), added, removed });
    } else if ((a as string).trim() !== (b as string).trim()) {
      rows.push({ key: s.key, label: s.label, before: a as string, after: b as string });
    }
  }
  return rows;
}
