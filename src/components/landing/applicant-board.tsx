import { Calendar03Icon, CheckmarkCircle02Icon, SentIcon, ViewIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { cn } from "@/lib/utils";
import { order } from "./effects";

// tone: màu nền và chữ của nhãn trạng thái (chữ đủ tương phản trên nền cùng sắc)
const STAGES = {
  new: { label: "Mới ứng tuyển", icon: SentIcon, tone: "bg-[#e0f0fd] text-[#075985]" },
  review: { label: "Đang xem hồ sơ", icon: ViewIcon, tone: "bg-[#fdf0d3] text-[#92400e]" },
  interview: { label: "Mời phỏng vấn", icon: Calendar03Icon, tone: "bg-[#ede8fd] text-[#5b21b6]" },
  hired: { label: "Đã nhận việc", icon: CheckmarkCircle02Icon, tone: "bg-[#d9f6e8] text-[#065f46]" },
} as const;

type Applicant = {
  role: string;
  meta: string;
  /** Số tiêu chí khớp trên 4 */
  match: number;
  stage: keyof typeof STAGES;
  /** Nhân vật 3D đã tách nền, trong public/brand/avatars */
  avatar: string;
  /** Chỗ đứng quanh tiêu đề trên màn rộng */
  place: string;
  tilt: string;
};

// Ứng viên tưởng tượng, chỉ để minh hoạ: nhân vật vẽ 3D, không tên, không ảnh người thật
const APPLICANTS: readonly Applicant[] = [
  {
    role: "Kỹ sư Backend",
    meta: "TP. Hồ Chí Minh · 6 năm",
    match: 4,
    stage: "interview",
    avatar: "/brand/avatars/ky-su.webp",
    place: "xl:top-[14%] xl:left-0",
    tilt: "xl:-rotate-4",
  },
  {
    role: "Kế toán tổng hợp",
    meta: "Hà Nội · 5 năm",
    match: 3,
    stage: "review",
    avatar: "/brand/avatars/ke-toan.webp",
    place: "xl:bottom-[18%] xl:left-8",
    tilt: "xl:rotate-3",
  },
  {
    role: "Chuyên viên Marketing",
    meta: "Đà Nẵng · 4 năm",
    match: 4,
    stage: "hired",
    avatar: "/brand/avatars/marketing.webp",
    place: "xl:top-[20%] xl:right-0",
    tilt: "xl:rotate-4",
  },
  {
    role: "Nhân viên kinh doanh",
    meta: "Bình Dương · 2 năm",
    match: 2,
    stage: "new",
    avatar: "/brand/avatars/kinh-doanh.webp",
    place: "xl:right-8 xl:bottom-[12%]",
    tilt: "xl:-rotate-3",
  },
];

/** Thẻ ngang nhỏ: avatar tròn, vị trí, nơi làm, trạng thái; vạch dưới đáy là mức khớp tiêu chí. */
function ApplicantCard({ a, index }: { a: Applicant; index: number }) {
  const stage = STAGES[a.stage];
  return (
    <li className={cn("pop xl:pointer-events-auto xl:absolute xl:w-64", a.place)} style={order(index)}>
      <div className="bob" style={order(index)}>
        <div className={a.tilt}>
          <SpotlightCard
            theme="light"
            spotlightColor="#5b78c9"
            intensity={0.35}
            spotlightSize={220}
            borderGlow={1}
            className="applicant-chip rounded-xl! p-0! text-left text-card-foreground"
          >
            <div className="flex items-center gap-3 p-3">
              <span className="size-14 shrink-0 overflow-hidden rounded-full bg-linear-to-b from-[#eef1f9] to-[#c9d3ea]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={a.avatar}
                  alt=""
                  className="size-full origin-[50%_40%] scale-110 object-cover object-[50%_30%]"
                />
              </span>
              <div className="flex min-w-0 flex-1 flex-col">
                <h3 className="truncate text-sm leading-tight font-bold">{a.role}</h3>
                <p className="truncate text-xs text-muted-foreground">{a.meta}</p>
                <p className="mt-1.5 flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                      stage.tone,
                    )}
                  >
                    <Icon icon={stage.icon} size={12} />
                    {stage.label}
                  </span>
                  <span className="tabular text-[11px] font-semibold text-muted-foreground">
                    {a.match}/4<span className="sr-only"> tiêu chí khớp</span>
                  </span>
                </p>
              </div>
            </div>
            <span aria-hidden className="block h-[3px] bg-muted">
              <span className="bg-brand-gradient block h-full rounded-r-full" style={{ width: `${a.match * 25}%` }} />
            </span>
          </SpotlightCard>
        </div>
      </div>
    </li>
  );
}

/**
 * Đầu khu doanh nghiệp: tiêu đề ở giữa, thẻ ứng viên nhỏ bay hai bên (dưới 1280px xếp lưới bên dưới).
 * Là hình minh hoạ: theo dõi trạng thái ứng viên thuộc dịch vụ tuyển hộ chưa mở.
 */
export function ApplicantBoard({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex flex-col items-center gap-8 xl:min-h-[35rem] xl:justify-center">
      <div className="relative z-10 flex max-w-[38rem] flex-col items-center gap-5 text-center">{children}</div>

      <ul
        aria-label="Ví dụ ứng viên"
        className="grid w-full max-w-[17rem] gap-3 sm:max-w-xl sm:grid-cols-2 xl:pointer-events-none xl:absolute xl:inset-0 xl:block xl:max-w-none"
      >
        {APPLICANTS.map((a, i) => (
          <ApplicantCard key={a.role} a={a} index={i} />
        ))}
      </ul>

      <p className="relative z-10 text-center text-[11px] text-balance text-muted-foreground xl:absolute xl:inset-x-0 xl:bottom-0 xl:mx-auto xl:max-w-[26rem]">
        Hình minh hoạ. Theo dõi trạng thái ứng viên thuộc dịch vụ tuyển hộ, sắp ra mắt.
      </p>
    </div>
  );
}
