import Link from "next/link";
import {
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  BookOpen01Icon,
  Briefcase01Icon,
  Download04Icon,
  Edit02Icon,
  GlobalIcon,
  Mortarboard02Icon,
  RepeatIcon,
  UserEdit01Icon,
  ViewIcon,
  Delete02Icon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { cn } from "@/lib/utils";

/** Một ví dụ cụ thể về cách ghép: AI chỉ viết câu khung có chỗ trống, hồ sơ thật được điền vào sau. */
export function FillExample() {
  const chip = "rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[0.85em] font-semibold text-primary";
  return (
    <div className="flex flex-col gap-3">
      <ol className="reveal-grid grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr_auto_1fr]">
        <li className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">1 · Câu khung do AI viết</p>
          <p className="text-[15px] leading-relaxed">
            <span className={chip}>số năm</span> năm kinh nghiệm <span className={chip}>lĩnh vực</span>, thế mạnh{" "}
            <span className={chip}>kỹ năng</span>.
          </p>
          <p className="mt-auto text-xs text-muted-foreground">Chỉ có chỗ trống, chưa có dữ kiện nào của bạn.</p>
        </li>
        <Arrow />
        <li className="flex flex-col gap-3 rounded-2xl border bg-card p-5">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">2 · Hồ sơ của bạn</p>
          <dl className="flex flex-col gap-1.5 text-[15px]">
            {[
              ["số năm", "5"],
              ["lĩnh vực", "Kế toán"],
              ["kỹ năng", "Excel"],
            ].map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 border-b border-dashed pb-1.5 last:border-0">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-auto text-xs text-muted-foreground">Nằm trên máy chủ của chúng tôi, không gửi cho AI.</p>
        </li>
        <Arrow />
        <li className="flex flex-col gap-3 rounded-2xl border border-primary/40 bg-card p-5 ring-1 ring-primary/10">
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">3 · Câu trong CV</p>
          <p className="text-lg leading-snug font-semibold text-balance">
            5 năm kinh nghiệm Kế toán, thế mạnh Excel.
          </p>
          <p className="mt-auto text-xs text-muted-foreground">Mỗi dữ kiện đều lấy từ hồ sơ bạn đã nhập.</p>
        </li>
      </ol>
      <p className="text-center text-xs text-muted-foreground">
        Ví dụ minh hoạ. Biến nào bạn để trống thì cả câu đó được bỏ đi, hệ thống không điền chữ thay thế.
      </p>
    </div>
  );
}

function Arrow() {
  return (
    <li aria-hidden className="flex items-center justify-center text-primary max-md:rotate-90">
      <Icon icon={ArrowRight01Icon} size={26} />
    </li>
  );
}

const GROUPS: ReadonlyArray<{ title: string; text: string; icon: IconType; items: readonly string[] }> = [
  {
    title: "Phong cách chung",
    text: "Dùng được cho hầu hết vị trí.",
    icon: Edit02Icon,
    items: ["Gọn gàng", "Hiện đại", "Cổ điển", "Thanh lịch", "Tối giản", "Dòng thời gian"],
  },
  {
    title: "Theo ngành nghề",
    text: "Bố cục nhấn đúng thứ nhà tuyển dụng ngành đó tìm.",
    icon: Briefcase01Icon,
    items: [
      "Kỹ sư phần mềm",
      "Marketing · Kinh doanh",
      "Sáng tạo · Thiết kế",
      "Quản lý cấp cao",
      "Sinh viên · Fresher",
      "Học thuật · Nghiên cứu",
    ],
  },
  {
    title: "Chuẩn quốc tế",
    text: "Khi bạn ứng tuyển công ty hoặc học bổng ở nước ngoài.",
    icon: GlobalIcon,
    items: [
      "Châu Âu · Europass",
      "Kiểu Harvard (Mỹ)",
      "Mỹ · ATS 1 trang",
      "Anh Quốc · UK CV",
      "Úc · Resume",
      "Canada · Resume",
      "Đức · Lebenslauf",
      "Nhật Bản · Shokumu keirekisho",
    ],
  },
];

/** Các nhóm mẫu CV có sẵn. Tên lấy theo bộ mẫu trong hệ thống; còn có mẫu theo cấp bậc từ Intern đến Manager. */
export function TemplateGroups() {
  return (
    <div className="flex flex-col gap-4">
      <ul className="reveal-grid grid gap-3 lg:grid-cols-3">
        {GROUPS.map((g) => (
          <li key={g.title} className="glow-card lift flex flex-col gap-4 rounded-3xl border bg-card p-6">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <Icon icon={g.icon} size={22} />
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-lg font-semibold">{g.title}</h3>
              <p className="text-sm text-muted-foreground">{g.text}</p>
            </div>
            <ul className="flex flex-wrap gap-1.5">
              {g.items.map((name) => (
                <li key={name} className="rounded-4xl border bg-muted/60 px-3 py-1 text-[13px] font-medium">
                  {name}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <p className="reveal rounded-2xl border border-dashed bg-card/60 px-5 py-3.5 text-center text-sm text-muted-foreground">
        Ngoài ra còn mẫu theo cấp bậc công việc, từ thực tập sinh đến quản lý. AI gợi ý mẫu và màu hợp với vị trí, bạn
        luôn được tự đổi.
      </p>
    </div>
  );
}

const USES: ReadonlyArray<{ title: string; text: string; icon: IconType }> = [
  {
    title: "Ứng tuyển nhiều vị trí",
    text: "Nhập hồ sơ một lần. Mỗi tin tuyển dụng là một CV riêng, nhấn đúng điều tin đó cần.",
    icon: RepeatIcon,
  },
  {
    title: "Sinh viên, mới ra trường",
    text: "Chưa có nhiều kinh nghiệm thì hệ thống đưa học vấn, dự án và kỹ năng lên trước.",
    icon: Mortarboard02Icon,
  },
  {
    title: "Chuyển ngành",
    text: "Sắp xếp lại kinh nghiệm sẵn có theo tiêu chí của vị trí mới, không thêm thứ bạn chưa làm.",
    icon: UserEdit01Icon,
  },
  {
    title: "Ứng tuyển ở nước ngoài",
    text: "Chọn mẫu theo chuẩn từng nước, từ Europass đến CV kiểu Nhật.",
    icon: GlobalIcon,
  },
];

export function UseCases() {
  return (
    <ul className="reveal-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {USES.map((u) => (
        <li key={u.title} className="glow-card lift group flex flex-col gap-3 rounded-3xl border bg-card p-6">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary motion-safe:transition-transform motion-safe:group-hover:scale-110">
            <Icon icon={u.icon} size={22} />
          </span>
          <h3 className="text-lg font-semibold">{u.title}</h3>
          <p className="text-[15px] text-muted-foreground">{u.text}</p>
        </li>
      ))}
    </ul>
  );
}

const CONTROLS: ReadonlyArray<{ title: string; text: string; icon: IconType }> = [
  { title: "Chỉnh sửa trực tiếp", text: "Sửa từng câu ngay trên bản xem trước, chọn câu tóm tắt bạn ưng.", icon: Edit02Icon },
  { title: "Tải PDF", text: "Bản PDF trình bày rõ ràng, máy đọc được, sẵn sàng đính kèm email.", icon: Download04Icon },
  { title: "Xem và tải dữ liệu", text: "Xem mọi thông tin bạn đã nhập, tải về dạng JSON bất cứ lúc nào.", icon: ViewIcon },
  { title: "Xoá khi muốn", text: "Yêu cầu xoá tài khoản, hồ sơ và file CV của bạn.", icon: Delete02Icon },
];

/** Bốn quyền chủ động của người dùng với CV và dữ liệu của mình. */
export function Controls() {
  return (
    <ul className="reveal-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {CONTROLS.map((c) => (
        <li key={c.title} className="flex gap-4 rounded-2xl border bg-card p-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Icon icon={c.icon} size={20} />
          </span>
          <span className="flex flex-col gap-1">
            <span className="text-[15px] font-semibold">{c.title}</span>
            <span className="text-sm text-muted-foreground">{c.text}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const READ_MORE = [
  { href: "/cam-nang/viet-cv-khop-mo-ta-cong-viec", title: "Viết CV khớp mô tả công việc", tag: "Viết CV" },
  { href: "/cam-nang/cv-qua-vong-loc-tu-dong-ats", title: "CV qua vòng lọc tự động (ATS)", tag: "Viết CV" },
  { href: "/cam-nang/sinh-vien-moi-ra-truong-viet-cv", title: "Mới ra trường: viết CV khi chưa nhiều kinh nghiệm", tag: "Viết CV" },
];

/** Dẫn sang ba bài cẩm nang liên quan nhất. */
export function ReadMore() {
  return (
    <ul className="reveal-grid grid gap-3 md:grid-cols-3">
      {READ_MORE.map((a) => (
        <li key={a.href}>
          <Link
            href={a.href}
            prefetch={false}
            className={cn(
              "glow-card lift group flex h-full items-start gap-4 rounded-2xl border bg-card p-5 outline-none",
              "focus-visible:ring-[3px] focus-visible:ring-ring/50",
            )}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon icon={BookOpen01Icon} size={20} />
            </span>
            <span className="flex flex-1 flex-col gap-1">
              <span className="text-xs font-semibold tracking-wide text-primary uppercase">{a.tag}</span>
              <span className="text-[15px] leading-snug font-semibold group-hover:underline">{a.title}</span>
            </span>
            <Icon icon={ArrowUpRight01Icon} size={18} className="mt-1 shrink-0 text-muted-foreground" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
