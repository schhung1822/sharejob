/**
 * Cẩm nang xin việc - phần dùng chung cho màn hình Admin (form soạn bài) và server action: lược đồ kiểm tra dữ liệu,
 * kiểm tra đường dẫn / ảnh bìa, sắp xếp lại thứ tự. Chỉ hàm thuần, không đụng cơ sở dữ liệu, dùng được ở cả client.
 */
import { z } from "zod";
import { foldVi, slugify } from "@/lib/utils";
import type { HandbookCoverIcon } from "@/lib/handbook";

export const HANDBOOK_STATUSES = ["DRAFT", "PUBLISHED"] as const;
export type HandbookStatusValue = (typeof HANDBOOK_STATUSES)[number];
export const HANDBOOK_STATUS_LABELS: Record<HandbookStatusValue, string> = {
  DRAFT: "Bản nháp",
  PUBLISHED: "Đã đăng",
};

/** Biểu tượng của ảnh bìa vẽ bằng CSS (khớp `HandbookCoverIcon`; Record bắt buộc đủ mọi giá trị). */
export const HANDBOOK_COVER_ICON_LABELS: Record<HandbookCoverIcon, string> = {
  cv: "Hồ sơ, CV",
  ats: "Mục tiêu, ATS",
  interview: "Phỏng vấn",
  question: "Câu hỏi, ý tưởng",
  salary: "Lương, đãi ngộ",
  map: "Bản đồ, khu vực",
  graduate: "Sinh viên mới ra trường",
};
export const HANDBOOK_COVER_ICONS = Object.keys(HANDBOOK_COVER_ICON_LABELS) as HandbookCoverIcon[];

/** Số tông màu của ảnh bìa vẽ bằng CSS (khớp `COVER_TONES` trong components/handbook/parts.tsx). */
export const HANDBOOK_TONE_COUNT = 7;

export function isHandbookCoverIcon(v: unknown): v is HandbookCoverIcon {
  return typeof v === "string" && (HANDBOOK_COVER_ICONS as string[]).includes(v);
}

/** Tông màu hợp lệ (số nguyên 0..6); giá trị lạ về 0 để ảnh bìa không bao giờ hỏng. */
export function normalizeCoverTone(v: unknown): number {
  return typeof v === "number" && Number.isInteger(v) && v >= 0 && v < HANDBOOK_TONE_COUNT ? v : 0;
}

/* ---------- Đường dẫn bài (slug) ---------- */

export const HANDBOOK_SLUG_MIN = 3;
export const HANDBOOK_SLUG_MAX = 80;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Gợi ý đường dẫn từ tiêu đề: "Viết CV khớp JD" → "viet-cv-khop-jd". */
export function slugFromTitle(title: string): string {
  return slugify(title, HANDBOOK_SLUG_MAX);
}

/** Chuẩn hoá khi người dùng gõ vào ô đường dẫn: bỏ dấu, chữ thường, ký tự lạ thành "-". Giữ "-" cuối để còn gõ tiếp. */
export function normalizeSlugInput(raw: string): string {
  return foldVi(raw)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, HANDBOOK_SLUG_MAX);
}

export function slugError(slug: string): string | null {
  if (!slug) return "Nhập đường dẫn bài viết";
  if (slug.length < HANDBOOK_SLUG_MIN) return `Đường dẫn cần ít nhất ${HANDBOOK_SLUG_MIN} ký tự`;
  if (slug.length > HANDBOOK_SLUG_MAX) return `Đường dẫn tối đa ${HANDBOOK_SLUG_MAX} ký tự`;
  if (!SLUG_RE.test(slug)) return "Chỉ dùng chữ thường không dấu, số và dấu gạch ngang";
  return null;
}

/** Slug chưa bị chiếm: "bai" → "bai", "bai-2", "bai-3"... (dùng khi tự đặt đường dẫn cho chủ đề). */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`;
}

/* ---------- Ảnh bìa ---------- */

const COVER_IMAGE_RE = /^\/handbook\/(?:[A-Za-z0-9._-]+\/)*[A-Za-z0-9._-]+\.(?:webp|jpe?g|png)$/i;

/** Ảnh bìa là đường dẫn trong public/handbook (không nhận địa chỉ web, không thoát khỏi thư mục). Để trống là hợp lệ. */
export function coverImageError(path: string): string | null {
  const value = path.trim();
  if (!value) return null;
  if (value.includes("..") || value.includes("\\") || /[?#%\s]/.test(value)) return "Đường dẫn ảnh không hợp lệ";
  // Địa chỉ web (https://...) rơi vào đây: chỉ nhận ảnh có sẵn trong dự án
  if (!value.startsWith("/handbook/")) return "Ảnh phải nằm trong thư mục public/handbook (bắt đầu bằng /handbook/)";
  if (value.includes("//")) return "Đường dẫn ảnh không hợp lệ";
  if (!COVER_IMAGE_RE.test(value)) return "Chỉ nhận ảnh .webp, .jpg, .jpeg hoặc .png";
  return null;
}

/* ---------- Thẻ ---------- */

export const HANDBOOK_MAX_TAGS = 8;
export const HANDBOOK_TAG_MAX = 30;

/** "CV, jd ,  CV,,Ứng tuyển" → ["CV", "jd", "Ứng tuyển"]: bỏ trống, bỏ trùng (không phân biệt hoa thường, dấu). */
export function normalizeTags(input: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of input) {
    const tag = raw.replace(/\s+/g, " ").trim();
    if (!tag) continue;
    const key = foldVi(tag);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

/** Chuỗi người dùng gõ ("CV, JD, Ứng tuyển") → danh sách thẻ. */
export function parseTagsText(text: string): string[] {
  return normalizeTags(text.split(/[,\n;]/));
}

/* ---------- Điều kiện đăng ---------- */

export const HANDBOOK_PUBLISH_MIN_EXCERPT = 20;
export const HANDBOOK_PUBLISH_MIN_BODY = 100;

/** Lý do chưa đăng được một bài (rỗng = đăng được). Bản nháp thì không bị chặn. */
export function publishBlockers(article: { excerpt: string; body: string }): string[] {
  const blockers: string[] = [];
  if (article.excerpt.trim().length < HANDBOOK_PUBLISH_MIN_EXCERPT)
    blockers.push(`Tóm tắt cần ít nhất ${HANDBOOK_PUBLISH_MIN_EXCERPT} ký tự`);
  if (article.body.trim().length < HANDBOOK_PUBLISH_MIN_BODY)
    blockers.push(`Nội dung cần ít nhất ${HANDBOOK_PUBLISH_MIN_BODY} ký tự`);
  return blockers;
}

/** Có ít nhất một mục lớn bắt đầu bằng "## " (để trang bài viết dựng được mục lục)? */
export function hasSections(body: string): boolean {
  return /^##\s+\S/m.test(body);
}

/* ---------- Lược đồ kiểm tra ---------- */

export const HANDBOOK_TITLE_MAX = 160;
export const HANDBOOK_EXCERPT_MAX = 400;
export const HANDBOOK_BODY_MAX = 60_000;

export const handbookArticleInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(5, "Tiêu đề cần ít nhất 5 ký tự")
      .max(HANDBOOK_TITLE_MAX, `Tiêu đề tối đa ${HANDBOOK_TITLE_MAX} ký tự`),
    slug: z
      .string()
      .trim()
      .superRefine((v, ctx) => {
        const message = slugError(v);
        if (message) ctx.addIssue({ code: "custom", message });
      }),
    excerpt: z.string().trim().max(HANDBOOK_EXCERPT_MAX, `Tóm tắt tối đa ${HANDBOOK_EXCERPT_MAX} ký tự`),
    categoryId: z.string().trim().min(1, "Chọn chủ đề").max(40),
    tags: z
      .array(z.string().max(120))
      .max(40)
      .transform((tags) => normalizeTags(tags))
      .refine((tags) => tags.length <= HANDBOOK_MAX_TAGS, `Tối đa ${HANDBOOK_MAX_TAGS} thẻ`)
      .refine((tags) => tags.every((t) => t.length <= HANDBOOK_TAG_MAX), `Mỗi thẻ tối đa ${HANDBOOK_TAG_MAX} ký tự`),
    body: z.string().trim().max(HANDBOOK_BODY_MAX, `Nội dung tối đa ${HANDBOOK_BODY_MAX} ký tự`),
    coverIcon: z.string().refine(isHandbookCoverIcon, "Chọn biểu tượng ảnh bìa"),
    coverTone: z
      .number()
      .int()
      .min(0)
      .max(HANDBOOK_TONE_COUNT - 1, "Chọn tông màu ảnh bìa"),
    coverImage: z
      .string()
      .trim()
      .max(200)
      .superRefine((v, ctx) => {
        const message = coverImageError(v);
        if (message) ctx.addIssue({ code: "custom", message });
      })
      .transform((v) => (v ? v : null)),
    aiAssisted: z.boolean(),
    status: z.enum(HANDBOOK_STATUSES),
    sortOrder: z.number().int().min(0, "Thứ tự từ 0 trở lên").max(9999, "Thứ tự tối đa 9999").nullish(),
  })
  .superRefine((v, ctx) => {
    if (v.status !== "PUBLISHED") return;
    // Bản nháp được lưu dở dang; đăng thì phải đủ nội dung
    if (v.excerpt.length < HANDBOOK_PUBLISH_MIN_EXCERPT)
      ctx.addIssue({
        code: "custom",
        path: ["excerpt"],
        message: `Cần tóm tắt ít nhất ${HANDBOOK_PUBLISH_MIN_EXCERPT} ký tự để đăng bài`,
      });
    if (v.body.length < HANDBOOK_PUBLISH_MIN_BODY)
      ctx.addIssue({
        code: "custom",
        path: ["body"],
        message: `Cần nội dung ít nhất ${HANDBOOK_PUBLISH_MIN_BODY} ký tự để đăng bài`,
      });
  });

export type HandbookArticleInput = z.input<typeof handbookArticleInputSchema>;

export const handbookCategoryInputSchema = z.object({
  name: z.string().trim().min(2, "Tên chủ đề cần ít nhất 2 ký tự").max(60, "Tên chủ đề tối đa 60 ký tự"),
});

/* ---------- Sắp xếp lại ---------- */

export type MovePlacement = "before" | "after";

/**
 * Đưa `id` tới trước/sau `targetId` trong danh sách id đang hiển thị. Trả về null nếu không làm được
 * (id không có trong danh sách, hoặc trùng đích). Danh sách đầu vào không bị sửa.
 */
export function reorderIds(
  ids: readonly string[],
  id: string,
  targetId: string,
  placement: MovePlacement,
): string[] | null {
  if (id === targetId || !ids.includes(id) || !ids.includes(targetId)) return null;
  const rest = ids.filter((x) => x !== id);
  const at = rest.indexOf(targetId);
  rest.splice(placement === "before" ? at : at + 1, 0, id);
  return rest;
}

/** Đánh lại số thứ tự 0..n-1 theo `nextIds`; chỉ trả những dòng có số thay đổi (để không ghi thừa). */
export function renumber(
  current: ReadonlyArray<{ id: string; sortOrder: number }>,
  nextIds: readonly string[],
): Array<{ id: string; sortOrder: number }> {
  const before = new Map(current.map((r) => [r.id, r.sortOrder]));
  const updates: Array<{ id: string; sortOrder: number }> = [];
  nextIds.forEach((id, index) => {
    if (before.get(id) !== index) updates.push({ id, sortOrder: index });
  });
  return updates;
}
