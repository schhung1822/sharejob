import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import { CtaTiles } from "@/components/landing/hero-backgrounds";
import { cn } from "@/lib/utils";

/*
 * Khối dùng chung của ba trang đầu khu (ứng viên, doanh nghiệp, cộng tác viên).
 */

/** Nhãn nhỏ phía trên tiêu đề. */
export function Eyebrow({ children, dot, onDark }: { children: React.ReactNode; dot?: boolean; onDark?: boolean }) {
  return (
    <p
      className={cn(
        "inline-flex w-fit items-center gap-2 rounded-4xl border px-3 py-1 text-xs font-semibold tracking-wide uppercase",
        onDark ? "border-white/20 bg-white/10 text-white" : "bg-card text-foreground",
      )}
    >
      {dot ? (
        <span aria-hidden className={cn("size-2 rounded-full", onDark ? "bg-(--market-accent)" : "bg-brand-green")} />
      ) : null}
      {children}
    </p>
  );
}

/** Một mục của trang: khung rộng tối đa, trượt vào khi cuộn tới (AnimatedContent). `labelledBy` là id của tiêu đề trong mục. */
export function Section({
  labelledBy,
  className,
  children,
}: {
  labelledBy: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={labelledBy}
      className={cn("reveal mx-auto flex w-full max-w-page flex-col gap-8 px-3 md:px-4", className)}
    >
      {children}
    </section>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  title,
  description,
  center,
  action,
}: {
  /** Cũng là đích của link neo (menu, chân trang) */
  id: string;
  eyebrow: string;
  title: string;
  description?: string;
  center?: boolean;
  action?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 px-1",
        center ? "items-center text-center" : "md:flex-row md:items-end md:justify-between",
      )}
    >
      <div className={cn("flex flex-col gap-3", center && "items-center")}>
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 id={id} className="max-w-2xl scroll-mt-28 text-3xl font-bold tracking-tight text-balance md:text-4xl">
          {title}
        </h2>
        {description ? (
          <p className="max-w-2xl text-[15px] text-pretty text-muted-foreground md:text-base">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/** Các bước đánh số 01, 02, 03... nối nhau bằng một đường vẽ dần khi cuộn tới. */
export function Steps({
  items,
}: {
  items: ReadonlyArray<{ title: string; text: string; icon?: IconType; action?: React.ReactNode }>;
}) {
  const four = items.length === 4;
  return (
    <ol className={cn("reveal-grid grid gap-3", four ? "sm:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3")}>
      {items.map((s, i) => (
        <li key={s.title} className="glow-card lift group flex flex-col gap-3 rounded-3xl border bg-card p-6">
          <div aria-hidden className="flex items-center gap-3">
            <span className="bg-brand-gradient flex size-12 shrink-0 items-center justify-center rounded-2xl font-mono text-sm font-semibold text-white shadow-brand motion-safe:transition-transform motion-safe:group-hover:scale-110">
              {s.icon ? <Icon icon={s.icon} size={22} /> : String(i + 1).padStart(2, "0")}
            </span>
            {i < items.length - 1 ? (
              <span
                className={cn(
                  "draw-x hidden h-0.5 flex-1 rounded-full bg-linear-to-r from-primary/70 to-brand-blue/10",
                  four ? "lg:block" : "md:block",
                )}
              />
            ) : null}
          </div>
          {s.icon ? (
            <p aria-hidden className="font-mono text-xs font-semibold text-primary">
              BƯỚC {i + 1}
            </p>
          ) : null}
          <h3 className="text-lg font-semibold">{s.title}</h3>
          <p className="text-[15px] text-muted-foreground">{s.text}</p>
          {s.action ? <div className="mt-auto pt-1 text-sm">{s.action}</div> : null}
        </li>
      ))}
    </ol>
  );
}

export type FaqItem = { q: string; a: React.ReactNode };

/** Câu hỏi thường gặp - dùng <details> nên mở được cả khi chưa tải JavaScript. */
export function Faq({ items }: { items: readonly FaqItem[] }) {
  return (
    <Section
      labelledBy="hoi-dap"
      className="lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start lg:gap-12"
    >
      <SectionHeading id="hoi-dap" eyebrow="Hỏi đáp" title="Câu hỏi thường gặp" />
      <div className="reveal-grid flex flex-col gap-2">
        {items.map((item) => (
          <details key={item.q} data-from="right" className="group rounded-2xl border bg-card open:border-primary/40">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-2xl px-5 py-4 text-[15px] font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              {item.q}
              <Icon
                icon={ArrowDown01Icon}
                size={18}
                className="shrink-0 text-primary transition-transform group-open:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <div className="px-5 pb-5 text-[15px] text-pretty text-muted-foreground">{item.a}</div>
          </details>
        ))}
      </div>
    </Section>
  );
}

/**
 * Lời kêu gọi cuối trang: tràn hết bề ngang và nối thẳng xuống chân trang (lề âm triệt lề trên của chân trang),
 * nên chỉ đặt làm khối cuối cùng của trang.
 */
export function CtaBand({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="relative isolate -mb-16 px-5 py-20 md:-mb-24 md:py-32">
      <CtaTiles />
      <div className="reveal flex flex-col items-center gap-4 text-center">
        <h2 id={id} className="max-w-2xl text-3xl font-bold tracking-tight text-balance md:text-5xl">
          {title}
        </h2>
        <p className="max-w-xl text-[15px] text-pretty text-muted-foreground md:text-lg">{description}</p>
        <div className="mt-3 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </section>
  );
}
