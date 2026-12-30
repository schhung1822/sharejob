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

const TITLE_MARKUP = /\\([!-/:-@[-`{-~])|`([^`]+)`|\[([^\]]*)\]\([^)]*\)|&#x([0-9a-f]{1,6});|~~|\*+(?=\S)|(?<=\S)\*+/gi;

/** Tên mục không còn ký hiệu markdown: "**Đọc** JD \\[mới\\]" → "Đọc JD [mới]". */
function plainTitle(raw: string): string {
  return raw
    .replace(TITLE_MARKUP, (_, escaped?: string, code?: string, link?: string, hex?: string) =>
      hex
        ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff))
        : (escaped ?? code ?? (link ? plainTitle(link) : "")),
    )
    .trim();
}

/** Mục lục từ các tiêu đề "## " của bài (bỏ qua khối mã); id trùng nhau được đánh số để neo không đụng nhau. */
export function extractToc(body: string): TocItem[] {
  const seen = new Map<string, number>();
  const toc: TocItem[] = [];
  let fence: string | null = null;
  for (const line of body.split("\n")) {
    const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (mark && (fence === null || (mark.startsWith(fence) && !line.trim().slice(mark.length)))) {
      fence = fence === null ? mark : null;
      continue;
    }
    if (fence !== null) continue;
    const m = /^##\s+(.+?)\s*$/.exec(line);
    if (!m) continue;
    const title = plainTitle(m[1]!);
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
  /** Website của đối tác (https). Chưa có thì logo không có liên kết. */
  url?: string;
  /** Nhãn ngắn thể hiện nhóm vai trò, hiện thành chip trên thẻ. */
  tag?: string;
  /** Đối tác là ai - chép lại từ chính website của họ, không tự thêm. */
  about?: string;
  /** Đối tác làm gì trong sharejob.vn. Chưa có thông tin chính thức thì để trống, trang không hiện dòng này. */
  role?: string;
};

export const PARTNERS: Partner[] = [
  {
    slug: "iconnex",
    name: "iConneX",
    logo: "/brand/partners/iconnex.png",
    url: "https://iconnex.vn",
    tag: "Thiết lập mô hình",
    about: "Hệ sinh thái Chiến lược - Truyền thông - Triển khai, nơi doanh nghiệp và nhân tài kết nối.",
    role: "Thiết lập mô hình hoạt động của sharejob.vn; các tin tuyển dụng đầu tiên trên sharejob.vn được nhập từ iconnex.vn.",
  },
  {
    slug: "noti-vn",
    name: "noti.vn",
    logo: "/brand/partners/noti-vn.png",
    dark: true,
    url: "https://noti.vn",
    tag: "Khởi tạo và tư vấn",
    about: "Xây dựng AI cho vận hành doanh nghiệp.",
    role: "Đơn vị khởi tạo dự án (sharejob.vn phát triển từ AI-CV by noti.vn, nền tảng tạo CV bằng AI), đồng thời tư vấn hướng phát triển cho sharejob.vn.",
  },
  {
    slug: "nextgency",
    name: "Nextgency",
    logo: "/brand/partners/nextgency.png",
    url: "https://www.nextgency.vn",
    tag: "Phát triển nền tảng",
    about:
      "Agency digital marketing: thiết kế website, quảng cáo Google, Facebook, TikTok và giải pháp marketing tổng thể cho doanh nghiệp.",
    role: "Đơn vị phát triển và hoàn thiện nền tảng sharejob.vn.",
  },
  {
    slug: "soict",
    name: "SoICT - Đại học Bách khoa Hà Nội",
    logo: "/brand/partners/soict.png",
    url: "https://soict.hust.edu.vn",
    tag: "Nguồn ứng viên",
    about: "Trường Công nghệ Thông tin và Truyền thông, Đại học Bách khoa Hà Nội.",
    role: "Cung cấp nguồn ứng viên đầu vào hằng năm, giúp kết nối sinh viên, người đi làm và doanh nghiệp.",
  },
  {
    slug: "dx-academy",
    name: "DX Academy",
    logo: "/brand/partners/dx-academy.png",
    tag: "Nguồn ứng viên",
    role: "Cung cấp nguồn ứng viên đầu vào hằng năm, giúp kết nối sinh viên, người đi làm và doanh nghiệp.",
  },
];

/** Thứ tự đối tác ở chân trang (trang Giới thiệu theo thứ tự trong PARTNERS). Slug không có trong danh sách xếp cuối. */
const FOOTER_ORDER = ["iconnex", "nextgency", "noti-vn", "soict", "dx-academy"];

export function footerPartners(): Partner[] {
  const rank = (p: Partner) => {
    const i = FOOTER_ORDER.indexOf(p.slug);
    return i < 0 ? FOOTER_ORDER.length : i;
  };
  return [...PARTNERS].sort((a, b) => rank(a) - rank(b));
}

/** Chữ thay thế của logo đối tác (dùng chung trang Giới thiệu và chân trang). */
export function partnerAlt(p: Pick<Partner, "name">): string {
  return `Logo ${p.name}`;
}

/** Tên miền hiển thị cạnh liên kết, vd "noti.vn". Trả null nếu đối tác chưa có website. */
export function partnerHost(p: Pick<Partner, "url">): string | null {
  if (!p.url) return null;
  return new URL(p.url).host.replace(/^www\./, "");
}

/** Nhãn đọc cho liên kết bao quanh logo. */
export function partnerLinkLabel(p: Pick<Partner, "name">): string {
  return `Mở website của ${p.name} (tab mới)`;
}
