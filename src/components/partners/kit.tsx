import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowUpRight01Icon,
  BookOpen01Icon,
  Building03Icon,
  CheckmarkCircle02Icon,
  File02Icon,
  InboxIcon,
  InformationCircleIcon,
  MapsIcon,
  Mortarboard01Icon,
  PaintBoardIcon,
  Search01Icon,
  SecurityCheckIcon,
  Share08Icon,
  Target02Icon,
  UserIcon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { JobCard } from "@/components/jobs/job-card";
import { PARTNERS, partnerAlt, type Partner } from "@/lib/handbook";
import type { JobSummary } from "@/lib/jobboard";
import { PARTNER_PAGES, PARTNER_ROLES, type PartnerKind, type PartnerPage } from "@/lib/partner-pages";
import { partnerHref } from "@/lib/partners";
import { resumeHref } from "@/lib/resume-path";
import { cn } from "@/lib/utils";

/**
 * Phần nền và nội dung của trang đối tác: liên kết, logo đôi, sơ đồ vai trò, danh sách việc, ghi chú cuối trang và nội
 * dung các khối theo vai trò (`kind`). Bố cục và màu nằm ở ./partner-page-view.tsx; chữ sửa ở đây và ở
 * src/lib/partner-pages.ts.
 */

export type PartnerTotals = { jobs: number; companies: number; provinces: number; imported: number };

export type PartnerViewProps = {
  partner: Partner;
  page: PartnerPage;
  /** Tên miền website của đối tác, null khi chưa có */
  host: string | null;
  jobs: JobSummary[];
  /** Số đếm từ tin thật đang hiển thị; null khi chưa có tin thật */
  totals: PartnerTotals | null;
  collaboratorOpen: boolean;
};

/** Vòng focus cho phần tử nằm trên mảng tối cố định (không đổi theo giao diện sáng/tối). */
export const FOCUS_ON_DARK = "outline-none focus-visible:ring-[3px] focus-visible:ring-white/70";
export const PAGE = "mx-auto w-full max-w-page px-3 md:px-4";

/** Liên kết trong trang: trang cần đăng nhập đi qua resumeHref để đăng nhập xong quay lại đúng chỗ. */
export function Internal({ href, ...props }: { href: string; className?: string; children: ReactNode }) {
  return href.startsWith("/app") ? (
    <a href={resumeHref(href)} {...props} />
  ) : (
    <Link href={href} prefetch={false} {...props} />
  );
}

export function External({
  href,
  className,
  children,
  arrow = true,
}: {
  href: string;
  className?: string;
  children: ReactNode;
  arrow?: boolean;
}) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
      {arrow ? <Icon icon={ArrowUpRight01Icon} size={15} className="shrink-0" /> : null}
      <span className="sr-only">(mở tab mới)</span>
    </a>
  );
}

/** Tiêu đề trang: phần `soft` in nhạt thành một dòng riêng, cụm `mark` trong phần còn lại được nhấn. */
export function Headline({ page, mark, soft }: { page: PartnerPage; mark: string; soft: string }) {
  const rest = page.headline.slice(page.soft.length).trimStart();
  const at = rest.indexOf(page.mark);
  // Dữ liệu lệch (unit test đã canh) thì in nguyên tiêu đề, không cắt ghép sai
  if (!page.headline.startsWith(page.soft) || at < 0) return <>{page.headline}</>;
  return (
    <>
      <span className={soft}>{page.soft} </span>
      {rest.slice(0, at)}
      <span className={mark}>{page.mark}</span>
      {rest.slice(at + page.mark.length)}
    </>
  );
}

/** Logo đối tác × logo sharejob. `plate` là khuôn của ô logo, đổi theo từng kiểu trình bày. */
export function Lockup({ partner, plate, joiner }: { partner: Partner; plate: string; joiner?: string }) {
  const box = cn("flex h-14 items-center justify-center px-3 md:h-16 md:px-4", plate);
  return (
    <div className="flex flex-wrap items-center gap-2 md:gap-3">
      <span className={cn(box, partner.dark ? "bg-logo-surface-dark" : "bg-logo-surface")}>
        <Image
          src={partner.logo}
          alt={partnerAlt(partner)}
          width={200}
          height={80}
          priority
          className="max-h-9 w-auto max-w-28 object-contain md:max-h-11 md:max-w-40"
        />
      </span>
      {/* Dấu × đi cùng logo sharejob để màn hẹp xuống dòng không bỏ nó lại một mình */}
      <span className="flex items-center gap-2 md:gap-3">
        <span aria-hidden className={cn("text-lg", joiner ?? "text-muted-foreground")}>
          ×
        </span>
        <span className={cn(box, "bg-logo-surface")}>
          <Image
            src="/brand/sharejob-logo.png"
            alt="sharejob.vn"
            width={141}
            height={26}
            priority
            className="h-auto w-28 md:w-[141px]"
          />
        </span>
      </span>
    </div>
  );
}

export type TeamRole = {
  tag: string;
  summary: string;
  /** Vai trò của đối tác đang xem */
  here: boolean;
  members: { slug: string; name: string; href: string; current: boolean }[];
};

/** Bốn vai trò trong dự án và các đối tác giữ từng vai trò, cho sơ đồ "Ai làm gì ở sharejob.vn". */
export function teamRoles(slug: string): TeamRole[] {
  return PARTNER_ROLES.map((role) => {
    const members = PARTNERS.filter((p) => p.tag === role.tag).map((m) => ({
      slug: m.slug,
      name: PARTNER_PAGES[m.slug]?.shortName ?? m.name,
      href: partnerHref(m.slug),
      current: m.slug === slug,
    }));
    return { tag: role.tag, summary: role.summary, here: members.some((m) => m.current), members };
  });
}

/** Tên các đối tác trong một vai trò: đối tác đang xem là chữ thường có aria-current, còn lại là liên kết. */
export function TeamMembers({
  role,
  chip,
  current,
  link,
}: {
  role: TeamRole;
  chip: string;
  current: string;
  link: string;
}) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {role.members.map((m) => (
        <li key={m.slug}>
          {m.current ? (
            <span aria-current="page" className={cn(chip, current)}>
              {m.name}
            </span>
          ) : (
            <Link href={m.href} prefetch={false} className={cn(chip, link)}>
              {m.name}
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
}

const MD_SPAN = ["md:col-span-2", "md:col-span-1"];
const XL_SPAN = ["xl:col-span-3", "xl:col-span-2", "xl:col-span-1"];

/** Danh sách việc bằng thẻ việc của sharejob.vn. `more` (nếu có) lấp nốt hàng cuối để danh sách ít tin không hở trống. */
export function JobGrid({ jobs, more }: { jobs: JobSummary[]; more?: ReactNode }) {
  return (
    <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {jobs.map((j) => (
        <li key={j.id} className="flex">
          <JobCard job={j} className="w-full" />
        </li>
      ))}
      {more ? <li className={cn("flex", MD_SPAN[jobs.length % 2], XL_SPAN[jobs.length % 3])}>{more}</li> : null}
    </ul>
  );
}

// ---------- Nội dung các khối "vai trò" ----------

export type Part = { icon: IconType; title: string; text: string; href?: string; cta?: string; soon?: boolean };

/** Ba nhóm người của mô hình (trang iConneX). Cộng tác viên ghi "Sắp ra mắt" khi chương trình chưa mở. */
export function modelGroups(collaboratorOpen: boolean): Part[] {
  return [
    {
      icon: UserIcon,
      title: "Ứng viên",
      text: "Tìm việc, tạo CV theo từng tin, nộp hồ sơ và theo dõi trạng thái.",
      href: "/",
      cta: "Xem trang ứng viên",
    },
    {
      icon: Building03Icon,
      title: "Nhà tuyển dụng",
      text: "Đăng tin, nhận hồ sơ trong một hộp thư, mời phỏng vấn ngay trên đó.",
      href: "/nha-tuyen-dung",
      cta: "Xem trang nhà tuyển dụng",
    },
    collaboratorPart(collaboratorOpen),
  ];
}

function collaboratorPart(collaboratorOpen: boolean): Part {
  return {
    icon: Share08Icon,
    title: "Cộng tác viên",
    text: "Giới thiệu người phù hợp cho việc đang tuyển, hưởng hoa hồng khi tuyển thành công.",
    href: "/cong-tac-vien",
    cta: "Xem chương trình",
    soon: !collaboratorOpen,
  };
}

/** Các phần của nền tảng (trang Nextgency). */
export function platformParts(collaboratorOpen: boolean): Part[] {
  return [
    {
      icon: Search01Icon,
      title: "Tìm việc",
      text: "Lọc theo tỉnh/thành, ngành, mức lương, kinh nghiệm và hình thức làm việc.",
      href: "/viec-lam",
      cta: "Tìm việc",
    },
    {
      icon: MapsIcon,
      title: "Bản đồ việc làm",
      text: "Xem việc đang tuyển theo khu vực bạn muốn làm.",
      href: "/ban-do-viec-lam",
      cta: "Mở bản đồ",
    },
    {
      icon: File02Icon,
      title: "Tạo CV theo tin",
      text: "AI đọc mô tả công việc; thông tin của bạn được ghép vào CV trên máy chủ của sharejob.vn.",
      href: "/cv-ai",
      cta: "Xem cách tạo CV",
    },
    {
      icon: InboxIcon,
      title: "Đăng tin và hộp thư hồ sơ",
      text: "Doanh nghiệp đăng tin, nhận và xử lý hồ sơ ở một nơi.",
      href: "/nha-tuyen-dung",
      cta: "Xem trang doanh nghiệp",
    },
    {
      icon: BookOpen01Icon,
      title: "Cẩm nang xin việc",
      text: "Bài viết thực hành về CV, phỏng vấn và tìm việc.",
      href: "/cam-nang",
      cta: "Đọc cẩm nang",
    },
    collaboratorPart(collaboratorOpen),
  ];
}

/** Một mốc trên dòng thời gian: nhãn ngắn ở cột trái, thẻ nội dung ở cột phải. */
export type Step = { label: string; title: string; text: string; href: string; cta: string };

/** Từ công cụ tạo CV tới trang tuyển dụng (trang noti.vn): chỉ nêu điều chủ dịch vụ đã công bố ở trang Giới thiệu. */
export const ORIGIN_STEPS: Step[] = [
  {
    label: "Khởi đầu",
    title: "AI-CV by noti.vn",
    text: "Công cụ tạo CV theo mô tả công việc do noti.vn khởi tạo. Đây là nền của sharejob.vn.",
    href: "/cv-ai",
    cta: "Xem cách tạo CV",
  },
  {
    label: "Hôm nay",
    title: "sharejob.vn",
    text: "Trang tuyển dụng: tìm việc theo tỉnh/thành, ngành và mức lương, tạo CV theo từng tin, nộp hồ sơ ngay trên trang.",
    href: "/viec-lam",
    cta: "Xem việc đang tuyển",
  },
  {
    label: "Đồng hành",
    title: "Tư vấn hướng phát triển",
    text: "noti.vn tiếp tục tư vấn hướng phát triển cho sharejob.vn.",
    href: "/gioi-thieu",
    cta: "Xem giới thiệu sharejob.vn",
  },
];

/** Cách công cụ tạo CV làm việc trên sharejob.vn hôm nay (trang noti.vn). */
export const CV_POINTS: Part[] = [
  {
    icon: SecurityCheckIcon,
    title: "AI chỉ đọc mô tả công việc",
    text: "Thông tin cá nhân của bạn không gửi lên AI. Hệ thống ghép vào CV sau đó, trên máy chủ của sharejob.vn.",
  },
  {
    icon: CheckmarkCircle02Icon,
    title: "Không bịa thông tin",
    text: "Mọi dữ kiện trong CV lấy từ hồ sơ bạn nhập. Mục nào bạn chưa có thì bỏ, không điền thay.",
  },
  {
    icon: Target02Icon,
    title: "CV theo từng tin",
    text: "Dán mô tả công việc, hệ thống sắp xếp kinh nghiệm và kỹ năng của bạn theo yêu cầu của tin đó.",
  },
  {
    icon: PaintBoardIcon,
    title: "Mẫu CV và bản PDF",
    text: "Chọn mẫu, đổi màu rồi tải CV về dạng PDF để nộp.",
  },
];

/** Đường nối sinh viên, người đi làm với doanh nghiệp qua sharejob.vn (trang SoICT, DX Academy). */
export function talentSteps(shortName: string): Step[] {
  return [
    {
      label: shortName,
      title: "Sinh viên, người đi làm",
      text: "Tạo tài khoản ứng viên và chuẩn bị hồ sơ.",
      href: "/app/tao-cv",
      cta: "Tạo CV của bạn",
    },
    {
      label: "Nơi kết nối",
      title: "sharejob.vn",
      text: "Tạo CV theo từng tin, nộp hồ sơ và theo dõi trạng thái.",
      href: "/viec-lam",
      cta: "Xem việc đang tuyển",
    },
    {
      label: "Đầu ra",
      title: "Doanh nghiệp",
      text: "Nhận hồ sơ trong hộp thư, mời phỏng vấn và tuyển người phù hợp.",
      href: "/app/tin-tuyen-dung/moi",
      cta: "Đăng tin tuyển dụng",
    },
  ];
}

/** Nội dung cửa sổ minh hoạ ở đầu trang. Đây là hình vẽ, không phải ảnh chụp giao diện thật. */
export type WindowSpec = {
  /** Ba nhãn nổi quanh cửa sổ; nhãn không có biểu tượng thì mang một chấm màu */
  chips: { icon?: IconType; label: string }[];
  title: string;
  note: string;
  /** Dòng không có biểu tượng thì đánh số */
  rows: { icon?: IconType; text: string }[];
  sideTitle: string;
  tags: string[];
  pill: string;
  caption: string;
};

export function windowSpec(kind: PartnerKind, shortName: string, collaboratorOpen: boolean): WindowSpec {
  if (kind === "origin")
    return {
      chips: [
        { label: "AI-CV by noti.vn" },
        { icon: Search01Icon, label: "Tìm việc" },
        { icon: File02Icon, label: "Nộp hồ sơ" },
      ],
      title: "Tạo CV theo tin",
      note: "AI chỉ đọc mô tả công việc",
      rows: [{ text: "Dán mô tả công việc" }, { text: "AI lập khung CV" }, { text: "Ghép hồ sơ của bạn trên máy chủ" }],
      sideTitle: "CV của bạn",
      tags: ["Kinh nghiệm", "Kỹ năng", "Học vấn", "Dự án"],
      pill: "Tải PDF",
      caption: "Hình minh hoạ các bước tạo CV, không phải ảnh chụp màn hình.",
    };
  if (kind === "model")
    return {
      chips: [
        { icon: UserIcon, label: "Ứng viên" },
        { icon: Building03Icon, label: "Nhà tuyển dụng" },
        { icon: Share08Icon, label: "Cộng tác viên" },
      ],
      title: "Mô hình hoạt động",
      note: "Ba nhóm người",
      rows: [
        { icon: UserIcon, text: "Ứng viên tìm việc, nộp hồ sơ" },
        { icon: Building03Icon, text: "Nhà tuyển dụng đăng tin, nhận hồ sơ" },
        {
          icon: Share08Icon,
          text: collaboratorOpen ? "Cộng tác viên giới thiệu người phù hợp" : "Cộng tác viên (sắp ra mắt)",
        },
      ],
      sideTitle: "Gặp nhau ở",
      tags: ["Tin tuyển dụng", "Hồ sơ", "Phỏng vấn"],
      pill: "sharejob.vn",
      caption: "Hình minh hoạ mô hình ba nhóm người, không phải ảnh chụp màn hình.",
    };
  if (kind === "platform")
    return {
      chips: [
        { icon: Search01Icon, label: "Tìm việc" },
        { icon: File02Icon, label: "Tạo CV" },
        { icon: InboxIcon, label: "Hộp thư hồ sơ" },
      ],
      title: "Nền tảng sharejob.vn",
      note: "Các phần chính",
      rows: [
        { icon: Search01Icon, text: "Trang việc làm và bản đồ" },
        { icon: File02Icon, text: "Tạo CV theo từng tin" },
        { icon: InboxIcon, text: "Đăng tin và hộp thư hồ sơ" },
      ],
      sideTitle: "Trên nền tảng",
      tags: ["Tìm việc", "Bản đồ", "Tạo CV", "Đăng tin", "Cẩm nang"],
      pill: "sharejob.vn",
      caption: "Hình minh hoạ các phần của nền tảng, không phải ảnh chụp màn hình.",
    };
  return {
    chips: [
      { icon: Mortarboard01Icon, label: shortName },
      { icon: File02Icon, label: "Tạo CV" },
      { icon: Building03Icon, label: "Doanh nghiệp" },
    ],
    title: "Đường đến nơi làm việc",
    note: "Ba bước",
    rows: [
      { text: "Tạo tài khoản, chuẩn bị hồ sơ" },
      { text: "Tạo CV theo từng tin" },
      { text: "Nộp hồ sơ cho doanh nghiệp" },
    ],
    sideTitle: "Việc phù hợp",
    tags: ["Thực tập sinh", "Mới tốt nghiệp", "Đã đi làm"],
    pill: "Nộp hồ sơ",
    caption: "Hình minh hoạ đường đi của ứng viên, không phải ảnh chụp màn hình.",
  };
}

/** Ghi chú cuối trang: đối tác không kiểm duyệt tin, và cách ghi nhận nguồn đăng ký. */
export function Footnote({ shortName }: { shortName: string }) {
  return (
    <p className={cn(PAGE, "flex items-start gap-2 pb-4 text-sm text-muted-foreground")}>
      <Icon icon={InformationCircleIcon} size={17} className="mt-0.5 shrink-0" />
      <span>
        {shortName} không kiểm duyệt và không bảo đảm các tin tuyển dụng trên sharejob.vn. Nếu bạn tạo tài khoản sau khi
        vào sharejob.vn từ trang này, chúng tôi ghi nhận nguồn đăng ký. Bạn chỉ được tính vào số liệu gửi đối tác khi tự
        tích đồng ý, và số liệu không kèm tên, liên hệ hay CV của bạn. Xem{" "}
        <Link href="/bao-mat" className="font-medium text-foreground underline underline-offset-4">
          Chính sách bảo mật
        </Link>
        .
      </span>
    </p>
  );
}
