import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  File02Icon,
  Location01Icon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

/* Hình nhỏ trong ba thẻ bên dưới chỉ để minh hoạ, trình đọc màn hình bỏ qua. */

function ListVisual() {
  return (
    <div className="flex w-full flex-col gap-2">
      <div className="h-9 rounded-xl border bg-card opacity-60" />
      <div className="flex items-center gap-3 rounded-xl border-2 border-primary bg-card p-2.5 shadow-card-hover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105">
        <span className="bg-brand-gradient size-8 shrink-0 rounded-lg" />
        <span className="min-w-0">
          <span className="block text-sm font-semibold">Tin của bạn</span>
          <span className="block text-xs text-primary">Mức lương · Nơi làm việc</span>
        </span>
      </div>
      <div className="h-9 rounded-xl border bg-card opacity-60" />
    </div>
  );
}

function MapVisual() {
  const dots = ["top-4 left-8", "top-16 left-1/4", "top-8 right-12", "bottom-6 right-1/4", "bottom-5 left-10"];
  return (
    <div className="relative h-full w-full">
      <div className="hero-grid absolute inset-0" />
      {dots.map((d) => (
        <span key={d} className={cn("absolute size-3 rounded-full border-2 border-card bg-brand-blue/70", d)} />
      ))}
      <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2">
        <span className="absolute inset-0 rounded-full bg-primary/40 motion-safe:animate-ping" />
        <span className="bg-brand-gradient relative flex size-11 items-center justify-center rounded-full text-white shadow-brand">
          <Icon icon={Location01Icon} size={20} />
        </span>
      </span>
    </div>
  );
}

function CvVisual() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <span className="bg-brand-gradient inline-flex items-center gap-2 rounded-4xl px-4 py-2 text-sm font-semibold text-white shadow-brand motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105">
        <Icon icon={SparklesIcon} size={16} />
        Tạo CV theo việc này
      </span>
      <span className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2 text-sm font-medium">
        <Icon icon={File02Icon} size={18} className="text-primary" />
        CV bám theo tin của bạn
      </span>
    </div>
  );
}

const PLACES = [
  {
    visual: <ListVisual />,
    title: "Trang việc làm",
    text: "Người tìm việc lọc theo tỉnh/thành, ngành nghề, mức lương và thấy tin của bạn.",
  },
  {
    visual: <MapVisual />,
    title: "Bản đồ việc làm",
    text: "Tin có địa chỉ nơi làm việc rõ ràng được chấm lên bản đồ khu vực.",
  },
  {
    visual: <CvVisual />,
    title: "CV làm riêng cho tin",
    text: "Ngay trên tin, ứng viên có nút tạo CV bám theo đúng mô tả công việc bạn viết.",
  },
];

/** Tin đăng xuất hiện ở những đâu trên trang. */
export function WhereItShows() {
  return (
    <ul className="reveal-grid grid gap-3 md:grid-cols-3">
      {PLACES.map((p) => (
        <li key={p.title} className="glow-card lift group flex flex-col gap-4 rounded-3xl border bg-card p-4">
          <div
            aria-hidden
            className="flex h-40 items-center justify-center overflow-hidden rounded-2xl bg-linear-to-br from-primary/8 to-brand-blue/10 p-4"
          >
            {p.visual}
          </div>
          <div className="flex flex-col gap-1.5 px-2 pb-2">
            <h3 className="text-lg font-semibold">{p.title}</h3>
            <p className="text-[15px] text-muted-foreground">{p.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

const DO = [
  { title: "Tên vị trí đúng công việc", example: "Kế toán tổng hợp" },
  { title: "Lương ghi bằng số", example: "12 - 15 triệu/tháng" },
  { title: "Nơi làm việc cụ thể", example: "Toà nhà, đường, quận, tỉnh/thành" },
  { title: "Yêu cầu nói về năng lực", example: "Thành thạo Excel, có 1 năm làm kế toán" },
  { title: "Website hoặc fanpage công ty", example: "Để chúng tôi xác minh công ty có thật" },
];

const DONT = [
  { title: "Giới hạn giới tính", example: "“Chỉ tuyển nam”" },
  { title: "Giới hạn độ tuổi", example: "“Từ 22 đến 27 tuổi”" },
  { title: "Đòi hỏi ngoại hình", example: "“Ngoại hình ưa nhìn”" },
  { title: "Thu tiền người tìm việc", example: "“Đóng phí giữ chỗ”, “đặt cọc đồng phục”" },
  { title: "Không xác minh được công ty", example: "Không có website, fanpage hay thông tin nào" },
];

function Column({ title, items, good }: { title: string; items: typeof DO; good?: boolean }) {
  return (
    <div
      data-from={good ? "left" : "right"}
      className={cn(
        "flex flex-col gap-4 rounded-3xl border bg-card p-6 md:p-8",
        good ? "border-success/40" : "border-destructive/25",
      )}
    >
      <h3
        className={cn(
          "w-fit rounded-4xl px-3 py-1.5 text-sm font-semibold",
          good ? "bg-success/15 text-success-foreground" : "bg-destructive/10 text-destructive",
        )}
      >
        {title}
      </h3>
      <ul className="reveal-grid flex flex-col gap-2">
        {items.map((i) => (
          <li key={i.title} className="flex gap-3 rounded-2xl bg-muted/60 p-3">
            <Icon
              icon={good ? CheckmarkCircle02Icon : Cancel01Icon}
              size={20}
              className={cn("mt-0.5 shrink-0", good ? "text-success-foreground" : "text-destructive")}
            />
            <span>
              <span className="block text-[15px] font-semibold">{i.title}</span>
              <span className="block text-sm text-muted-foreground">{i.example}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Nên và không nên khi viết tin - khớp cảnh báo trong src/lib/job-posting.ts. */
export function PostingGuide() {
  return (
    <div className="reveal-grid grid gap-3 md:grid-cols-2">
      <Column good title="Tin dễ được duyệt" items={DO} />
      <Column title="Tin sẽ bị từ chối" items={DONT} />
    </div>
  );
}
