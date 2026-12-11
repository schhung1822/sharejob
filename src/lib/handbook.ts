/** Cẩm nang xin việc: kiểu dữ liệu và hàm thuần dùng chung cho server và client. */
import { slugify } from "@/lib/utils";

export type HandbookCategory = { slug: string; name: string };

export type HandbookCoverIcon = "cv" | "ats" | "interview" | "question" | "salary" | "map" | "graduate";

export type HandbookArticle = {
  slug: string;
  title: string;
  /** 1-2 câu tóm tắt, hiện ở thẻ bài viết và đầu bài */
  excerpt: string;
  category: HandbookCategory;
  /** Ngày đăng dạng yyyy-MM-dd (giờ Việt Nam) */
  publishedAt: string;
  tags: string[];
  /** `image`: đường dẫn ảnh trong public/; không có thì ảnh bìa vẽ bằng CSS theo `icon` và `tone` */
  cover: { icon: HandbookCoverIcon; tone: number; image?: string };
  /** Nội dung markdown; mỗi mục lớn bắt đầu bằng "## " (dùng làm mục lục) */
  body: string;
  /** true = nội dung soạn có AI hỗ trợ → trang bài viết phải ghi nhãn (Luật AI 134/2025) */
  aiAssisted: boolean;
};

/** Bản rút gọn cho danh sách - không mang nội dung bài. */
export type HandbookSummary = Omit<HandbookArticle, "body"> & { readingMinutes: number };

export type TocItem = { id: string; title: string };

export function headingId(title: string): string {
  return slugify(title, 80) || "muc";
}

/** Mục lục từ các tiêu đề "## " của bài; id trùng nhau được đánh số để neo không đụng nhau. */
export function extractToc(body: string): TocItem[] {
  const seen = new Map<string, number>();
  const toc: TocItem[] = [];
  for (const line of body.split("\n")) {
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const title = m[1]!;
    const base = headingId(title);
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    toc.push({ id: n === 1 ? base : `${base}-${n}`, title });
  }
  return toc;
}

/** Thời gian đọc ước tính (khoảng 220 tiếng mỗi phút, làm tròn lên), tối thiểu 1 phút. */
export function readingMinutes(body: string): number {
  const words = body
    .replace(/[#*_>`\-|]/g, " ")
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export function toHandbookSummary(article: HandbookArticle): HandbookSummary {
  const { body, ...rest } = article;
  return { ...rest, readingMinutes: readingMinutes(body) };
}

export function handbookHref(article: Pick<HandbookArticle, "slug">): string {
  return `/cam-nang/${article.slug}`;
}

/** Bài cùng chủ đề trước, rồi tới bài mới nhất khác - không kèm chính bài đang đọc. */
export function pickRelated<T extends Pick<HandbookArticle, "slug" | "category">>(
  all: T[],
  current: T,
  limit: number,
): T[] {
  const others = all.filter((a) => a.slug !== current.slug);
  const same = others.filter((a) => a.category.slug === current.category.slug);
  const rest = others.filter((a) => a.category.slug !== current.category.slug);
  return [...same, ...rest].slice(0, limit);
}

/** Đối tác của dự án - logo do chủ dịch vụ cung cấp (public/logo → public/brand/partners). */
export type Partner = {
  slug: string;
  name: string;
  logo: string;
  /** logo chữ trắng: đặt trên nền tối */ dark?: boolean;
};

export const PARTNERS: Partner[] = [
  { slug: "nextgency", name: "Nextgency", logo: "/brand/partners/nextgency.png" },
  { slug: "noti-vn", name: "noti.vn", logo: "/brand/partners/noti-vn.png", dark: true },
  { slug: "soict", name: "SOICT - Đại học Bách khoa Hà Nội", logo: "/brand/partners/soict.png" },
  { slug: "dx-academy", name: "DX Academy", logo: "/brand/partners/dx-academy.png" },
  { slug: "iconnex", name: "iConneX", logo: "/brand/partners/iconnex.png" },
  { slug: "kidemy", name: "Kidemy", logo: "/brand/partners/kidemy.png" },
];
