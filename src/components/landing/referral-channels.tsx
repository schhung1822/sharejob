import {
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Copy01Icon,
  Facebook01Icon,
  Linkedin01Icon,
  QrCodeIcon,
  SentIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/*
 * Hai cách giới thiệu, dựng thành một tấm lớn chia đôi theo đường chéo: một nhân vật sau lá thư mời (Tuyển hộ) và cả
 * nhóm sau một bài đăng (Chia sẻ link). Hình chỉ để minh hoạ (aria-hidden), nội dung nằm đủ ở phần chữ bên dưới.
 * Chương trình chưa mở: mọi câu ở đây mô tả cách DỰ KIẾN hoạt động.
 */

const AVATARS = "/brand/avatars";

function Person({ name, className }: { name: string; className: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- hình trang trí cỡ cố định, không cần bộ tối ưu ảnh
    <img
      src={`${AVATARS}/${name}.webp`}
      alt=""
      width={480}
      height={600}
      loading="lazy"
      draggable={false}
      className={cn("pointer-events-none absolute w-auto max-w-none select-none", className)}
    />
  );
}

/** Một nhân vật, một lá thư. */
function InviteScene({ hours }: { hours: number }) {
  return (
    <div aria-hidden className="relative mx-auto h-88 w-full max-w-md md:h-96">
      <Person
        name="ky-su"
        className="fade-foot-late -top-20 left-1/2 h-92 -translate-x-1/2 motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:-translate-y-2 md:-top-28 md:h-108"
      />
      <div className="absolute inset-x-2 bottom-0 -rotate-3 rounded-2xl bg-white p-5 text-left text-[#14181f] shadow-2xl motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:rotate-0 sm:inset-x-6">
        <p className="text-xs font-semibold text-[#007c40]">Lời mời dành riêng cho bạn</p>
        <p className="mt-0.5 text-lg leading-tight font-bold">Kỹ sư Backend</p>
        <p className="mt-2 text-sm leading-snug text-[#4b5563]">
          &ldquo;Bạn làm hệ thống thanh toán nhiều năm, đội này đang cần đúng việc đó.&rdquo;
        </p>
        <div className="mt-4 flex items-center gap-2 text-[13px] font-semibold">
          <span className="rounded-4xl bg-[#007c40] px-4 py-2 text-white">Ứng tuyển</span>
          <span className="rounded-4xl border border-[#d5dae1] px-3 py-2">Không quan tâm</span>
        </div>
      </div>
      <span className="absolute top-6 -right-2 flex rotate-6 items-center gap-1.5 rounded-4xl bg-(--market-accent) px-3.5 py-2 text-sm font-bold text-[#0b2a1b] shadow-xl md:top-16 md:-right-10 lg:-right-4 xl:-right-10">
        <Icon icon={Clock01Icon} size={16} /> Còn {formatNumber(hours)} giờ
      </span>
    </div>
  );
}

const CHANNELS = [
  {
    label: "Facebook",
    icon: Facebook01Icon,
    place: "-top-2 -left-2 -rotate-6 md:top-6 md:-left-14 lg:-left-5 xl:-left-14",
  },
  { label: "Zalo", icon: null, place: "-top-1 -right-1 rotate-6 md:top-8 md:-right-10 lg:-right-3 xl:-right-10" },
  {
    label: "LinkedIn",
    icon: Linkedin01Icon,
    place: "top-36 -left-3 rotate-3 md:top-40 md:-left-16 lg:-left-6 xl:-left-16",
  },
] as const;

/** Cả nhóm, một đường link. */
function ShareScene() {
  return (
    <div aria-hidden className="relative mx-auto h-88 w-full max-w-md md:h-96">
      <Person name="ke-toan" className="fade-foot top-2 left-[-7%] h-60 md:-top-2 md:h-76" />
      <Person name="kinh-doanh" className="fade-foot top-2 right-[-7%] h-60 md:-top-2 md:h-76" />
      <Person
        name="marketing"
        className="fade-foot-late -top-16 left-1/2 h-84 -translate-x-1/2 motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:-translate-y-2 md:-top-24 md:h-100"
      />
      {CHANNELS.map((c) => (
        <span
          key={c.label}
          className={cn(
            "absolute z-10 flex items-center gap-1.5 rounded-4xl bg-white px-3.5 py-2 text-sm font-bold text-[#174ea6] shadow-xl",
            c.place,
          )}
        >
          {c.icon ? <Icon icon={c.icon} size={16} /> : null}
          {c.label}
        </span>
      ))}
      <div className="absolute inset-x-2 bottom-0 rotate-2 overflow-hidden rounded-2xl bg-white text-left text-[#14181f] shadow-2xl motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:rotate-0 sm:inset-x-6">
        <div className="bg-market px-5 pt-4 pb-3 text-white">
          <p className="text-xs font-semibold text-white/80">Đang tuyển</p>
          <p className="text-lg leading-tight font-bold">Chuyên viên Marketing</p>
        </div>
        <p className="bg-(--market-accent) px-5 py-2 text-base font-bold text-[#0b2a1b]">15 - 22 triệu</p>
        <div className="flex items-center gap-2 px-5 py-3.5 text-[13px] font-semibold">
          <span className="min-w-0 flex-1 truncate rounded-4xl bg-[#eef1f5] px-4 py-2 font-mono text-[#374151]">
            sharejob.vn/gt/...
          </span>
          <span className="flex size-9 items-center justify-center rounded-full bg-[#174ea6] text-white">
            <Icon icon={Copy01Icon} size={16} />
          </span>
          <span className="flex size-9 items-center justify-center rounded-full border border-[#d5dae1]">
            <Icon icon={QrCodeIcon} size={16} />
          </span>
        </div>
      </div>
    </div>
  );
}

function Channel({
  name,
  lead,
  points,
  note,
  scene,
  backdrop,
  className,
}: {
  name: string;
  lead: string;
  points: ReadonlyArray<{ icon: typeof SentIcon; text: string }>;
  note: string;
  scene: React.ReactNode;
  /** Màu và đường cắt chéo của nửa này */
  backdrop: string;
  className?: string;
}) {
  return (
    <li className={cn("group relative isolate flex flex-col gap-8 px-5 pt-6 pb-10 text-white sm:px-8", className)}>
      <div aria-hidden className={cn("absolute inset-0 -z-10 rounded-[2rem]", backdrop)} />
      {scene}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-5">
        <div>
          <h3 className="text-5xl font-bold tracking-tight xl:text-6xl">{name}</h3>
          <p className="mt-2 text-lg font-medium text-pretty md:text-xl">{lead}</p>
        </div>
        <ul className="flex flex-col gap-3 text-base">
          {points.map((p) => (
            <li key={p.text} className="flex gap-3">
              <Icon icon={p.icon} size={22} className="mt-0.5 shrink-0 text-(--market-accent)" />
              {p.text}
            </li>
          ))}
        </ul>
        <p className="mt-auto border-t border-white/25 pt-4 text-sm">{note}</p>
      </div>
    </li>
  );
}

/** Hai cách giới thiệu của chương trình: mời riêng từng người (Tuyển hộ) và chia sẻ link. */
export function ReferralChannels({
  inviteHours,
  attributionDays,
  rates,
}: {
  inviteHours: number;
  attributionDays: number;
  /** % hoa hồng của hạng thấp nhất và cao nhất; null khi Admin đang ẩn mức phí */
  rates: { min: number; max: number } | null;
}) {
  return (
    <section
      aria-labelledby="hai-cach"
      className="mx-auto flex w-full max-w-page flex-col gap-24 overflow-x-clip px-3 md:gap-28 md:px-4"
    >
      <div className="reveal flex flex-col gap-4 px-1">
        <h2
          id="hai-cach"
          className="scroll-mt-28 text-4xl leading-[1.12] font-bold tracking-tight text-balance md:text-5xl lg:text-6xl lg:leading-[1.08] xl:text-7xl"
        >
          Quen một người thì <span className="text-primary">mời.</span>
          <br />
          Quen nhiều người thì <span className="text-brand-blue">chia sẻ.</span>
        </h2>
        <p className="max-w-2xl text-base text-pretty text-muted-foreground md:text-lg">
          Bạn chọn cách hợp với mình cho từng việc. Dưới đây là cách hai kênh dự kiến hoạt động.
        </p>
      </div>
      <div>
        <ul className="grid gap-24 lg:grid-cols-2 lg:gap-0">
          <Channel
            name="Tuyển hộ"
            lead="Bạn mời riêng một người mình biết rõ."
            scene={<InviteScene hours={inviteHours} />}
            backdrop="channel-invite lg:-right-12 lg:rounded-r-none lg:[clip-path:polygon(0_0,calc(100%-0.25rem)_0,calc(100%-6.25rem)_100%,0_100%)]"
            className="lg:pr-20 lg:pb-24"
            points={[
              { icon: SentIcon, text: "Hỏi trước, viết vài dòng nhận xét, rồi gửi lời mời cho đúng người đó" },
              {
                icon: CheckmarkCircle02Icon,
                text: `Trong ${formatNumber(inviteHours)} giờ, họ đọc nhận xét, tự chọn CV và tự quyết định nộp`,
              },
              { icon: Calendar03Icon, text: "Bạn theo dõi từng vòng phỏng vấn đến khi họ đi làm" },
            ]}
            note="Khi bạn còn ở hạng thấp, sharejob.vn đọc lại hồ sơ trước khi chuyển cho doanh nghiệp."
          />
          <Channel
            name="Chia sẻ link"
            lead="Bạn đăng một link, ai thấy hợp thì tự nộp."
            scene={<ShareScene />}
            backdrop="channel-share lg:-left-12 lg:rounded-l-none lg:[clip-path:polygon(6.25rem_0,100%_0,100%_100%,0.25rem_100%)]"
            className="lg:pb-24 lg:pl-20"
            points={[
              { icon: Copy01Icon, text: "Lấy link riêng cho từng tin và từng kênh bạn đăng" },
              {
                icon: Clock01Icon,
                text: `Hồ sơ được tính cho link mở sau cùng, trong ${formatNumber(attributionDays)} ngày`,
              },
              { icon: CheckmarkCircle02Icon, text: "Ứng viên tự chọn có cho bạn theo dõi hồ sơ hay không" },
            ]}
            note="Bài đăng phải nói rõ bạn có thể nhận hoa hồng."
          />
        </ul>
        {/* Hai nửa dồn về một ví: dải này đè lên mép dưới của tấm lớn */}
        <div className="relative z-10 mx-2 -mt-6 flex flex-col gap-5 rounded-3xl border bg-card p-6 shadow-card-hover sm:mx-6 md:flex-row md:items-center md:justify-between md:px-10 lg:mx-16 lg:-mt-14">
          <div className="flex items-start gap-4">
            <span
              aria-hidden
              className="bg-brand-gradient flex size-14 shrink-0 items-center justify-center rounded-2xl text-white shadow-brand"
            >
              <Icon icon={Wallet01Icon} size={28} />
            </span>
            <div>
              <h3 className="text-2xl font-bold tracking-tight md:text-3xl">Cả hai về chung một ví</h3>
              <p className="mt-1 text-[15px] text-pretty text-muted-foreground">
                Cùng một hạng, cùng một mức hoa hồng. Mỗi hồ sơ chỉ tính cho một cách.
              </p>
            </div>
          </div>
          {rates ? (
            <p className="flex shrink-0 flex-col md:items-end">
              <span className="text-brand-gradient tabular w-fit text-5xl font-bold tracking-tight whitespace-nowrap">
                {formatNumber(rates.min, 1)} - {formatNumber(rates.max, 1)}%
              </span>
              <span className="text-sm text-muted-foreground">phí dịch vụ, tuỳ hạng · mức dự kiến</span>
            </p>
          ) : null}
        </div>
        <p className="mt-4 px-1 text-center text-xs text-muted-foreground">
          Hình minh hoạ, nhân vật và vị trí trong hình không có thật.
        </p>
      </div>
    </section>
  );
}
