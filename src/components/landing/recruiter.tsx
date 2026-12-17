import {
  Briefcase01Icon,
  CheckmarkCircle02Icon,
  Factory01Icon,
  Mortarboard01Icon,
  UserSearch01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/* Chương trình cộng tác viên chưa mở: mọi khối ở đây mô tả cách DỰ KIẾN hoạt động. */

const PERSONAS = [
  {
    icon: UserSearch01Icon,
    title: "Người làm nhân sự, tuyển dụng",
    text: "Bạn quen việc sàng lọc và đã biết nhiều người đang muốn đổi việc.",
  },
  {
    icon: Briefcase01Icon,
    title: "Người quen rộng trong nghề",
    text: "Bạn biết ai giỏi việc gì trong ngành của mình, kể cả người chưa chủ động tìm việc.",
  },
  {
    icon: Mortarboard01Icon,
    title: "Câu lạc bộ, nhóm sinh viên",
    text: "Quanh bạn nhiều người đang cần chỗ thực tập và công việc đầu tiên.",
  },
  {
    icon: Factory01Icon,
    title: "Người ở gần khu công nghiệp",
    text: "Chủ nhà trọ, hàng quán hay công nhân đang làm thường biết ai đang cần việc.",
  },
];

export function Personas() {
  return (
    <ul className="reveal-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {PERSONAS.map((p) => (
        <li key={p.title} className="glow-card lift group flex flex-col gap-3 rounded-3xl border bg-card p-6">
          <span className="bg-brand-gradient flex size-14 items-center justify-center rounded-2xl text-white shadow-brand motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-6">
            <Icon icon={p.icon} size={26} />
          </span>
          <h3 className="text-lg leading-snug font-semibold">{p.title}</h3>
          <p className="text-[15px] text-muted-foreground">{p.text}</p>
        </li>
      ))}
    </ul>
  );
}

/** Một lần giới thiệu từ đầu đến cuối, kèm phép tính hoa hồng ví dụ. Các mốc lấy từ src/lib/fee-schedule.ts. */
export function PlacementStory({
  fee,
  salary,
  rankName,
  rate,
  installment1Pct,
  firstPayoutPct,
  guaranteeDays,
}: {
  /** Phí doanh nghiệp trả (triệu) */
  fee: number;
  /** Lương tháng ứng với mức phí đó (triệu), null nếu không tính được */
  salary: number | null;
  rankName: string;
  rate: number;
  /** % phí doanh nghiệp trả ở đợt 1 */
  installment1Pct: number;
  /** % hoa hồng chi ở đợt 1 */
  firstPayoutPct: number;
  guaranteeDays: number;
}) {
  const STORY = [
    {
      title: "Bạn nhớ tới một người quen",
      text: "Một công ty đang cần người. Bạn biết một người hợp, dù họ chưa chủ động tìm việc.",
    },
    { title: "Người đó đồng ý", text: "Họ được hỏi trước. Chỉ khi họ đồng ý, hồ sơ mới được gửi cho công ty." },
    { title: "Phỏng vấn và nhận việc", text: "Bạn theo dõi được hồ sơ đang ở bước nào." },
    {
      title: "Đi làm: bạn nhận đợt đầu",
      text: `Công ty trả đợt phí đầu (${formatNumber(installment1Pct, 1)}% phí). Sau đó bạn nhận ${formatNumber(firstPayoutPct, 1)}% hoa hồng.`,
    },
    {
      title: `Qua bảo hành ${guaranteeDays} ngày: bạn nhận đợt hai`,
      text: `Người bạn giới thiệu vẫn đang làm và công ty đã trả đủ phí. Bạn nhận ${formatNumber(100 - firstPayoutPct, 1)}% hoa hồng còn lại.`,
    },
  ];
  const total = (fee * rate) / 100;
  const first = (total * firstPayoutPct) / 100;
  return (
    <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <ol className="reveal-grid flex flex-col gap-3">
        {STORY.map((s, i) => (
          <li key={s.title} className="relative flex gap-4 rounded-3xl border bg-card p-5">
            {/* Đoạn nối sang bước sau */}
            {i < STORY.length - 1 ? (
              <span aria-hidden className="absolute top-full left-10 h-3 w-0.5 bg-primary/50" />
            ) : null}
            <span
              aria-hidden
              className="bg-brand-gradient flex size-10 shrink-0 items-center justify-center rounded-full font-mono text-sm font-semibold text-white"
            >
              {i + 1}
            </span>
            <div className="flex flex-col gap-1">
              <h3 className="text-[15px] font-semibold md:text-base">{s.title}</h3>
              <p className="text-[15px] text-muted-foreground">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="bg-market flex flex-col gap-5 rounded-3xl p-6 text-white md:p-8 lg:sticky lg:top-28">
        <p className="w-fit rounded-4xl bg-white/15 px-3 py-1 text-xs font-semibold">Ví dụ minh hoạ</p>
        <dl className="flex flex-col gap-3 text-[15px]">
          <div className="flex justify-between gap-4 border-b border-white/15 pb-3">
            <dt className="text-white/80">Phí công ty trả</dt>
            <dd className="tabular font-semibold">{formatNumber(fee)} triệu</dd>
          </div>
          {salary ? (
            <div className="flex justify-between gap-4 border-b border-white/15 pb-3">
              <dt className="text-white/80">Ứng với lương khoảng</dt>
              <dd className="tabular font-semibold">{formatNumber(salary)} triệu/tháng</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-4 border-b border-white/15 pb-3">
            <dt className="text-white/80">Hoa hồng hạng {rankName}</dt>
            <dd className="tabular font-semibold">{formatNumber(rate, 1)}%</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-white/80">Bạn nhận, chia làm hai đợt</dt>
            <dd className="tabular text-5xl font-bold tracking-tight text-(--market-accent)">
              {formatNumber(total, 2)} triệu
            </dd>
            <dd className="tabular text-sm text-white/80">
              Đợt 1: {formatNumber(first, 2)} triệu · Đợt 2: {formatNumber(total - first, 2)} triệu
            </dd>
          </div>
        </dl>
        <p className="text-sm text-white/75">Số trước thuế. Chương trình chưa mở, các mức có thể thay đổi.</p>
      </div>
    </div>
  );
}

export type Rank = { name: string; condition: string; rate: number };

/** Bậc thang hạng: cột càng cao hoa hồng càng lớn. Điện thoại xếp thành hàng với thanh ngang. */
export function RankLadder({ ranks }: { ranks: readonly Rank[] }) {
  const top = Math.max(...ranks.map((r) => r.rate), 1);
  return (
    <ol className="reveal-grid grid gap-3 md:grid-cols-5 md:items-end">
      {ranks.map((r, i) => (
        <li key={r.name} className="flex flex-col gap-2">
          <div
            aria-hidden
            className="grow-up bg-brand-gradient hidden items-start justify-center rounded-3xl pt-4 text-white shadow-brand md:flex"
            style={{ height: `${Math.max(4, (r.rate / top) * 15)}rem` }}
          >
            <span className="tabular text-3xl font-bold tracking-tight">{formatNumber(r.rate, 1)}%</span>
          </div>
          <div
            className={cn(
              "flex flex-col gap-2 rounded-3xl border bg-card p-4 md:min-h-32",
              i === ranks.length - 1 && "border-primary/60",
            )}
          >
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-lg font-semibold">{r.name}</h3>
              <span className="tabular text-xl font-bold text-primary md:sr-only">{formatNumber(r.rate, 1)}%</span>
            </div>
            <span aria-hidden className="h-2 overflow-hidden rounded-full bg-muted md:hidden">
              <span
                className="bg-brand-gradient block h-full rounded-full"
                style={{ width: `${(r.rate / top) * 100}%` }}
              />
            </span>
            <p className="text-sm text-muted-foreground">{r.condition}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

const YOURS = [
  "Tìm người phù hợp trong những người bạn biết",
  "Nói rõ về công việc và xin người đó đồng ý",
  "Giữ liên lạc cho tới khi họ đi làm",
];
const OURS = [
  "Tìm doanh nghiệp đang cần người",
  "Xem hồ sơ trước khi gửi cho doanh nghiệp",
  "Làm việc với doanh nghiệp về phí và thanh toán",
  "Trả hoa hồng cho bạn",
];

function Duty({ title, items, dark }: { title: string; items: string[]; dark?: boolean }) {
  return (
    <div
      data-from={dark ? "right" : "left"}
      className={cn(
        "lift flex flex-col gap-4 rounded-3xl p-6 md:p-8",
        dark ? "bg-market text-white" : "border bg-card",
      )}
    >
      <h3 className="text-2xl font-bold tracking-tight">{title}</h3>
      <ul className="flex flex-col gap-3 text-[15px]">
        {items.map((t) => (
          <li key={t} className="flex gap-3">
            <Icon
              icon={CheckmarkCircle02Icon}
              size={20}
              className={cn("mt-0.5 shrink-0", dark ? "text-(--market-accent)" : "text-success-foreground")}
            />
            {t}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Phần việc của cộng tác viên và của sàn. */
export function Duties() {
  return (
    <div className="reveal-grid grid gap-3 md:grid-cols-2">
      <Duty title="Bạn lo" items={YOURS} />
      <Duty dark title="sharejob.vn lo" items={OURS} />
    </div>
  );
}
