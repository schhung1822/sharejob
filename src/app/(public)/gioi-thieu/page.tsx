import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  BookOpen01Icon,
  Briefcase01Icon,
  CheckmarkCircle02Icon,
  MapsLocation01Icon,
  SecurityCheckIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon, type IconType } from "@/components/icon";
import { PillLabel } from "@/components/handbook/parts";
import { cn } from "@/lib/utils";
import { PARTNERS } from "@/lib/handbook";

export const metadata: Metadata = {
  title: "Giới thiệu",
  description:
    "sharejob.vn giúp bạn tìm việc theo nơi mình muốn sống: xem việc làm trên bản đồ, lọc theo ngành và mức lương, tạo CV khớp từng vị trí bằng AI.",
};

const HIGHLIGHTS: Array<{ icon: IconType; title: string; text: string }> = [
  {
    icon: MapsLocation01Icon,
    title: "Thấy việc làm trên bản đồ",
    text: "Xem việc theo từng tỉnh, thành và ngay trên bản đồ đường phố của khu vực bạn chọn.",
  },
  {
    icon: SparklesIcon,
    title: "CV khớp từng vị trí",
    text: "Dán mô tả công việc, hệ thống sắp xếp kinh nghiệm thật của bạn theo đúng tiêu chí tuyển dụng.",
  },
  {
    icon: SecurityCheckIcon,
    title: "Dữ liệu ở lại với bạn",
    text: "AI chỉ đọc mô tả công việc, không nhận họ tên, số điện thoại hay kinh nghiệm của bạn.",
  },
];

const FEATURES: Array<{ icon: IconType; title: string; text: string; href: string; cta: string }> = [
  {
    icon: Briefcase01Icon,
    title: "Tìm và lọc việc làm",
    text: "Tìm theo vị trí, kỹ năng, công ty. Lọc theo tỉnh/thành, ngành, mức lương, kinh nghiệm, cấp bậc và hình thức làm việc.",
    href: "/viec-lam",
    cta: "Xem việc làm",
  },
  {
    icon: MapsLocation01Icon,
    title: "Bản đồ việc làm",
    text: "Chế độ Cả nước cho biết nơi nào đang tuyển nhiều. Chế độ Theo khu vực hiện vị trí từng việc trong đô thị.",
    href: "/ban-do-viec-lam",
    cta: "Mở bản đồ",
  },
  {
    icon: SparklesIcon,
    title: "Tạo CV bằng AI",
    text: "AI phân tích mô tả công việc, hệ thống ghép hồ sơ thật của bạn trên máy chủ. Không bịa thêm dữ kiện nào.",
    href: "/cv-ai",
    cta: "Xem cách tạo CV",
  },
  {
    icon: BookOpen01Icon,
    title: "Cẩm nang xin việc",
    text: "Hướng dẫn thực hành về viết CV, phỏng vấn, tìm việc theo khu vực và thương lượng lương.",
    href: "/cam-nang",
    cta: "Đọc cẩm nang",
  },
];

const COMMITMENTS = [
  "AI chỉ nhận nội dung mô tả công việc đã che thông tin liên hệ.",
  "Mọi dữ kiện trong CV đều lấy từ hồ sơ bạn nhập - hệ thống không tự thêm kinh nghiệm, kỹ năng hay con số.",
  "Bạn xem, tải về, sửa hoặc xoá dữ liệu của mình bất cứ lúc nào.",
];

/** Trang giới thiệu: hero chữ lớn + thẻ kính, tính năng, cam kết, đối tác của dự án. */
export default function AboutPage() {
  return (
    <div className="flex flex-col gap-16 md:gap-24">
      <section aria-labelledby="gioi-thieu" className="relative isolate overflow-hidden bg-card">
        <div aria-hidden className="absolute inset-0 -z-10 flex items-start justify-center pt-6 md:pt-2">
          <Image
            src="/brand/sharejob-mark.png"
            alt=""
            width={640}
            height={640}
            priority
            className="float-slow size-72 opacity-10 md:size-[34rem]"
          />
        </div>
        <div className="mx-auto flex w-full max-w-page flex-col items-center px-3 pt-10 pb-10 md:px-4 md:pt-14 md:pb-14">
          <h1
            id="gioi-thieu"
            className="animate-in fade-in slide-in-from-bottom-6 text-[19vw] leading-none font-bold tracking-tighter duration-700 select-none motion-reduce:animate-none xl:text-[15rem]"
          >
            <span className="sr-only">Giới thiệu sharejob.vn</span>
            <span aria-hidden className="text-primary">
              share
            </span>
            <span aria-hidden className="text-brand-blue">
              job
            </span>
          </h1>

          <div className="glass animate-in fade-in slide-in-from-bottom-8 -mt-2 grid w-full gap-8 rounded-3xl p-5 duration-1000 motion-reduce:animate-none md:-mt-6 md:grid-cols-2 md:items-center md:p-8">
            <div className="flex flex-col gap-6">
              <p className="text-xs font-medium tracking-[0.3em] text-brand-blue-foreground uppercase">
                Việc làm · Bản đồ · CV
              </p>
              <p className="max-w-md text-base leading-relaxed text-pretty md:text-lg">
                sharejob.vn giúp bạn tìm việc theo đúng nơi mình muốn sống: xem việc làm trên bản đồ, lọc theo ngành và
                mức lương, rồi tạo CV khớp từng vị trí mà không phải gửi dữ liệu cá nhân cho AI.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  href="/viec-lam"
                  className="group rounded-4xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <PillLabel>Tìm việc ngay</PillLabel>
                </Link>
                <Button asChild variant="ghost" size="lg">
                  <Link href="/ban-do-viec-lam">Xem bản đồ việc làm</Link>
                </Button>
              </div>
            </div>
            <ul className="flex flex-col gap-3">
              {HIGHLIGHTS.map((h) => (
                <li key={h.title} className="flex gap-3 rounded-2xl border bg-card p-4">
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                    <Icon icon={h.icon} size={20} />
                  </span>
                  <div className="flex flex-col gap-0.5">
                    <p className="text-[15px] font-semibold">{h.title}</p>
                    <p className="text-sm text-muted-foreground">{h.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="tinh-nang"
        className="reveal mx-auto flex w-full max-w-page flex-col gap-6 px-3 md:px-4"
      >
        <div className="flex max-w-2xl flex-col gap-2">
          <h2 id="tinh-nang" className="text-2xl font-semibold tracking-tight md:text-3xl">
            Bạn làm được gì trên sharejob.vn
          </h2>
          <p className="text-[15px] text-muted-foreground">
            Từ lúc bắt đầu tìm cho tới khi nộp hồ sơ, mỗi bước đều có công cụ đi kèm.
          </p>
        </div>
        <ul className="reveal-grid grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f) => (
            <li key={f.href}>
              <Link
                href={f.href}
                prefetch={false}
                className="group lift flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/10 text-primary transition-transform duration-300 motion-safe:group-hover:scale-110">
                  <Icon icon={f.icon} size={22} />
                </span>
                <span className="text-lg font-semibold group-hover:text-primary">{f.title}</span>
                <span className="text-sm text-muted-foreground">{f.text}</span>
                <span className="mt-auto pt-2 text-sm font-semibold text-primary">{f.cta}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="cam-ket"
        className="reveal mx-auto grid w-full max-w-page gap-6 px-3 md:grid-cols-[1fr_1.2fr] md:items-center md:px-4"
      >
        <div className="flex flex-col gap-2">
          <h2 id="cam-ket" className="text-2xl font-semibold tracking-tight md:text-3xl">
            Điều chúng tôi cam kết
          </h2>
          <p className="text-[15px] text-muted-foreground">
            CV phải đúng sự thật về bạn, và dữ liệu cá nhân phải do bạn kiểm soát.
          </p>
          <Link href="/bao-mat" prefetch={false} className="text-sm font-semibold text-primary hover:underline">
            Đọc Chính sách bảo mật
          </Link>
        </div>
        <ul className="flex flex-col gap-3 rounded-3xl border bg-card p-5 text-[15px] md:p-7">
          {COMMITMENTS.map((c) => (
            <li key={c} className="flex gap-3">
              <Icon icon={CheckmarkCircle02Icon} size={20} className="mt-0.5 text-success-foreground" />
              {c}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="doi-tac" className="reveal mx-auto flex w-full max-w-page flex-col gap-6 px-3 md:px-4">
        <div className="flex flex-col items-center gap-2 text-center">
          <p className="text-xs font-medium tracking-[0.3em] text-muted-foreground uppercase">Đồng hành</p>
          <h2 id="doi-tac" className="text-2xl font-semibold tracking-tight md:text-3xl">
            Đối tác của dự án
          </h2>
        </div>
        <ul className="reveal-grid grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
          {PARTNERS.map((p) => (
            <li
              key={p.slug}
              className={cn(
                "lift flex h-28 items-center justify-center rounded-2xl border p-5",
                p.dark ? "bg-logo-surface-dark" : "bg-logo-surface",
              )}
            >
              <Image src={p.logo} alt={p.name} width={220} height={96} className="max-h-full w-auto object-contain" />
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="bat-dau"
        className="reveal bg-brand-gradient mx-3 flex max-w-page flex-col items-center gap-4 rounded-3xl px-6 py-10 text-center text-white md:mx-4 md:py-14 xl:mx-auto xl:w-full"
      >
        <h2 id="bat-dau" className="text-2xl font-semibold tracking-tight text-balance md:text-3xl">
          Bắt đầu từ nơi bạn muốn làm việc
        </h2>
        <p className="max-w-xl text-[15px] text-white/90">
          Mở bản đồ, chọn khu vực và xem những vị trí đang tuyển quanh đó.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button
            asChild
            size="lg"
            className="h-11 bg-white px-5 text-base text-(--brand-from) hover:bg-white/90 focus-visible:ring-white/70"
          >
            <Link href="/ban-do-viec-lam">Mở bản đồ việc làm</Link>
          </Button>
          <Button
            asChild
            variant="ghost"
            size="lg"
            className="h-11 px-5 text-base text-white hover:bg-white/15 hover:text-white focus-visible:ring-white/70"
          >
            <Link href="/cam-nang">Đọc cẩm nang xin việc</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
