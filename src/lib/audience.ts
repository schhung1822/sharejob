/**
 * Trang công khai chia làm ba khu, mỗi khu cho một nhóm người xem, có menu và nút chính riêng.
 * Dùng ở cả đầu trang (client) và chân trang (server) nên để trong module thường, KHÔNG đặt trong
 * file "use client": hằng số export từ file client chỉ là tham chiếu khi đọc ở server.
 */
export type Audience = "candidate" | "employer" | "recruiter";

export type AudienceLink = {
  href: string;
  label: string;
  /** Mục chỉ có khi Admin bật hiển thị phí và hoa hồng */
  needsFees?: boolean;
};

export const AUDIENCES: ReadonlyArray<{
  key: Audience;
  label: string;
  /** Trang đầu của khu */
  href: string;
  nav: readonly AudienceLink[];
}> = [
  {
    key: "candidate",
    label: "Ứng viên",
    href: "/",
    nav: [
      { href: "/viec-lam", label: "Việc làm" },
      { href: "/ban-do-viec-lam", label: "Bản đồ việc làm" },
      { href: "/cv-ai", label: "Tạo CV AI" },
      { href: "/cam-nang", label: "Cẩm nang" },
    ],
  },
  {
    key: "employer",
    label: "Doanh nghiệp",
    href: "/nha-tuyen-dung",
    nav: [
      { href: "/nha-tuyen-dung#cach-hoat-dong", label: "Cách hoạt động" },
      { href: "/nha-tuyen-dung#bang-phi", label: "Dịch vụ và phí", needsFees: true },
      { href: "/nha-tuyen-dung#hoi-dap", label: "Hỏi đáp" },
    ],
  },
  {
    key: "recruiter",
    label: "Cộng tác viên",
    href: "/cong-tac-vien",
    nav: [
      { href: "/cong-tac-vien#cach-lam", label: "Cách làm" },
      { href: "/cong-tac-vien#hoa-hong", label: "Hoa hồng", needsFees: true },
      { href: "/cong-tac-vien#hoi-dap", label: "Hỏi đáp" },
    ],
  },
];

/** Trang đang xem thuộc khu nào. Trang không thuộc khu doanh nghiệp / cộng tác viên là của ứng viên. */
export function audienceOf(pathname: string): Audience {
  const hit = AUDIENCES.find((a) => a.href !== "/" && (pathname === a.href || pathname.startsWith(`${a.href}/`)));
  return hit?.key ?? "candidate";
}
