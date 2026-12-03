import { MapsLocation01Icon, SecurityCheckIcon, SparklesIcon } from "@hugeicons/core-free-icons";
import { LogoMark } from "@/components/brand/logo";
import { Icon, type IconType } from "@/components/icon";
import { CountUp } from "./count-up";

type Tile = { pos: "tl" | "tr" | "bl" | "br"; value: number; label: string; text: string };

/** Chỉ nêu tính năng đang có và cam kết đã ghi trong chính sách - không thêm số liệu hay lời khen tự đặt. */
const REASONS: Array<{ icon: IconType; title: string; text: string }> = [
  {
    icon: MapsLocation01Icon,
    title: "Tìm việc trên bản đồ",
    text: "Xem việc làm ngay trên bản đồ của từng tỉnh/thành, lọc theo ngành và mức lương.",
  },
  {
    icon: SparklesIcon,
    title: "CV khớp đúng vị trí",
    text: "AI chỉ đọc mô tả công việc. CV ghép từ hồ sơ thật của bạn, không thêm dữ kiện nào.",
  },
  {
    icon: SecurityCheckIcon,
    title: "Dữ liệu do bạn kiểm soát",
    text: "Bạn xem, tải về, sửa hoặc xoá dữ liệu của mình bất cứ lúc nào.",
  },
];

/**
 * Khối "Con số ấn tượng" ở trang chủ - dải nền tối `bg-market` (cùng nền với chân trang) trải hết chiều rộng
 * màn hình, nội dung giữ trong max-w-page. Mọi con số đều ĐẾM từ dữ liệu đang hiển thị (không viết cứng, không ước lượng):
 * việc đang tuyển, công ty, tỉnh/thành có việc, ngành có việc.
 */
export function HomeNumbers({
  totals,
  fieldCount,
  sample,
}: {
  totals: { jobs: number; companies: number; provinces: number };
  /** Số ngành đang có ít nhất một việc */
  fieldCount: number;
  sample: boolean;
}) {
  const tiles: Tile[] = [
    { pos: "tl", value: totals.jobs, label: "Việc làm", text: "Đang tuyển trên sharejob.vn" },
    { pos: "tr", value: totals.companies, label: "Công ty", text: "Đang có vị trí mở" },
    { pos: "bl", value: totals.provinces, label: "Tỉnh/thành", text: "Có việc làm đang tuyển" },
    { pos: "br", value: fieldCount, label: "Ngành nghề", text: "Đang có nhu cầu tuyển dụng" },
  ];
  return (
    <section aria-labelledby="con-so" className="bg-market mt-12 overflow-hidden text-white md:mt-16">
      <div className="reveal mx-auto flex w-full max-w-page flex-col gap-8 px-3 py-10 md:gap-12 md:px-4 md:py-16">
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="rounded-4xl border border-white/15 bg-white/10 px-4 py-1 text-sm font-medium">
            sharejob.vn hôm nay
          </p>
          <h2 id="con-so" className="text-2xl font-semibold tracking-tight md:text-3xl">
            Con số <span className="text-(--market-accent)">ấn tượng</span>
          </h2>
          <p className="max-w-xl text-[15px] text-pretty text-white/75">
            Đếm trực tiếp từ các tin tuyển dụng đang mở trên trang{sample ? " - hiện là dữ liệu minh hoạ" : ""}.
          </p>
        </div>

        <div className="relative mx-auto w-full max-w-4xl">
          <div className="grid grid-cols-2 gap-3 md:gap-4">
            {tiles.map((t) => (
              <div key={t.pos} data-pos={t.pos} className="num-tile">
                <div className="flex h-full flex-col items-center justify-center gap-1 px-3 py-8 text-center md:px-8 md:py-14">
                  <p className="order-2 text-base font-semibold md:text-xl">{t.label}</p>
                  <p className="order-1 text-4xl leading-none font-semibold tracking-tight md:text-6xl">
                    <CountUp value={t.value} className="text-market-gradient" />
                  </p>
                  <p className="order-3 text-xs text-pretty text-white/75 md:text-sm">{t.text}</p>
                </div>
              </div>
            ))}
          </div>
          {/* Ô logo nằm trong khoảng hở hình thoi do bốn góc vát tạo ra */}
          <div aria-hidden className="float-slow absolute top-1/2 left-1/2 -translate-1/2">
            <div className="flex size-11 rotate-45 items-center justify-center rounded-xl bg-logo-surface shadow-lg md:size-[5.5rem] md:rounded-3xl">
              <LogoMark decorative size={56} className="size-6 -rotate-45 md:size-12" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-5 border-t border-white/10 pt-7">
          <h3 className="text-center text-xl font-semibold tracking-tight">Vì sao chọn sharejob.vn?</h3>
          <ul className="grid gap-5 md:grid-cols-3 md:gap-6">
            {REASONS.map((r) => (
              <li key={r.title} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-(--market-accent)"
                >
                  <Icon icon={r.icon} size={20} />
                </span>
                <div className="flex flex-col gap-1">
                  <p className="text-[15px] font-semibold">{r.title}</p>
                  <p className="text-sm text-white/75">{r.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
