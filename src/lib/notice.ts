import { z } from "zod";
import { blocksToLines, parseRichText, richTextToPlain } from "@/lib/rich-text";

/**
 * Thông báo hệ thống (trung tâm thông báo ở góc phải web): có tiêu đề và nội dung chi tiết.
 * Tiêu đề luôn hiện trong danh sách; nội dung chỉ mở khi người xem bấm vào thông báo.
 *
 * Nội dung dùng đúng định dạng của tin tuyển dụng (markdown rút gọn, xem `@/lib/rich-text`): chỉ đậm, nghiêng, tiêu đề
 * nhỏ và danh sách, không liên kết, ảnh hay HTML, hiển thị bằng phần tử React (`RichBlocks`).
 *
 * Phần thuần (không import gì của máy chủ): dùng ở Admin, popup, máy chủ và test.
 */

export const NOTICE_TITLE_MAX = 150;
/** Nội dung nằm trong dữ liệu mọi trang gửi xuống (tối đa 30 thông báo): giữ vừa phải. */
export const NOTICE_CONTENT_MAX = 2000;

export const NOTICE_LEVELS = ["info", "warning"] as const;
export type NoticeLevel = (typeof NOTICE_LEVELS)[number];
export const NOTICE_LEVEL_LABELS: Record<NoticeLevel, string> = { info: "Thông tin", warning: "Cảnh báo" };

export const NOTICE_AUDIENCES = ["ALL", "CANDIDATE", "ADMIN"] as const;
export type NoticeAudience = (typeof NOTICE_AUDIENCES)[number];
export const NOTICE_AUDIENCE_LABELS: Record<NoticeAudience, string> = {
  ALL: "Mọi người",
  CANDIDATE: "Ứng viên",
  ADMIN: "Quản trị",
};

/** Mức độ lạ (dữ liệu cũ) được coi là thông tin. */
export const noticeLevelOf = (level: string): NoticeLevel => (level === "warning" ? "warning" : "info");

/** Tiêu đề một dòng: gộp mọi khoảng trắng và xuống dòng. */
const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

/** Nội dung chỉ có ký hiệu định dạng trống (`### `, `- `...) coi như không có nội dung. */
export function normalizeNoticeContent(content: string): string {
  const raw = content.replace(/\r\n?/g, "\n");
  // Xét theo chữ thật của từng khối (không tính ký hiệu đầu dòng), nên tiêu đề hay mục danh sách trống không đếm
  return blocksToLines(parseRichText(raw)).some((line) => line.trim()) ? raw.trim() : "";
}

export function hasNoticeBody(content: string): boolean {
  return Boolean(normalizeNoticeContent(content));
}

export const noticeInputSchema = z.object({
  title: z
    .string()
    .transform(oneLine)
    .pipe(
      z
        .string()
        .min(3, "Nhập tiêu đề (ít nhất 3 ký tự).")
        .max(NOTICE_TITLE_MAX, `Tiêu đề tối đa ${NOTICE_TITLE_MAX} ký tự.`),
    ),
  content: z
    .string()
    .max(NOTICE_CONTENT_MAX, `Nội dung tối đa ${NOTICE_CONTENT_MAX} ký tự.`)
    .default("")
    .transform(normalizeNoticeContent),
  level: z.enum(NOTICE_LEVELS).default("info"),
  audience: z.enum(NOTICE_AUDIENCES).default("ALL"),
  isActive: z.boolean().default(true),
  startsAt: z.string().optional().nullable(),
  endsAt: z.string().optional().nullable(),
});

/**
 * Đoạn tóm tắt hiện dưới tiêu đề trong danh sách: chữ trơn của nội dung (danh sách thành "• ý"), gộp khoảng trắng,
 * cắt ở ranh giới từ.
 */
export function noticePreview(content: string, max = 140): string {
  const plain = richTextToPlain(content).replace(/\s+/g, " ").trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,;:.\-–•]+$/, "")}…`;
}

export type NoticePhase = "live" | "scheduled" | "expired" | "off";

export const NOTICE_PHASE_LABELS: Record<NoticePhase, string> = {
  live: "Đang hiển thị",
  scheduled: "Hẹn giờ",
  expired: "Đã hết hạn",
  off: "Đang tắt",
};

/** Tình trạng hiển thị: tắt tay > chưa tới giờ > đã quá hạn > đang hiển thị. */
export function noticePhase(
  n: { isActive: boolean; startsAt: Date | null; endsAt: Date | null },
  now: Date = new Date(),
): NoticePhase {
  if (!n.isActive) return "off";
  if (n.startsAt && n.startsAt > now) return "scheduled";
  if (n.endsAt && n.endsAt < now) return "expired";
  return "live";
}
