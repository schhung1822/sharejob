"use client";

import { Tabs } from "radix-ui";
import { ArrowDown02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";

export type CriterionDemo = { key: string; title: string; check: string; before: string; after: string };

/** Bấm từng tiêu chí chấm CV để xem nó soi cái gì và một ví dụ sửa. Đặt trên nền tối (.bg-market). */
export function CvCriteria({ items }: { items: readonly CriterionDemo[] }) {
  return (
    <Tabs.Root
      defaultValue={items[0]!.key}
      orientation="vertical"
      className="grid w-full gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
    >
      <Tabs.List aria-label="Tiêu chí chấm CV" className="grid grid-cols-2 content-start gap-2 md:grid-cols-1">
        {items.map((c, i) => (
          <Tabs.Trigger
            key={c.key}
            value={c.key}
            className="flex cursor-pointer items-center gap-3 rounded-2xl border border-white/15 bg-white/5 px-3 py-3 text-left text-sm font-semibold text-white outline-none transition-all hover:bg-white/12 focus-visible:ring-[3px] focus-visible:ring-white/70 data-[state=active]:border-transparent data-[state=active]:bg-white data-[state=active]:text-(--market-from) md:px-4 md:data-[state=active]:translate-x-1"
          >
            <span aria-hidden className="font-mono text-xs opacity-70">
              {String(i + 1).padStart(2, "0")}
            </span>
            {c.title}
          </Tabs.Trigger>
        ))}
      </Tabs.List>
      {items.map((c) => (
        <Tabs.Content
          key={c.key}
          value={c.key}
          className="flex flex-col gap-3 rounded-3xl bg-card p-5 text-card-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-white/70 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-right-4 motion-safe:duration-300 md:p-7"
        >
          <h3 className="text-xl font-bold tracking-tight">{c.title}</h3>
          <p className="text-[15px] text-muted-foreground">{c.check}</p>
          <div className="mt-1 rounded-2xl border border-destructive/25 bg-destructive/5 p-4">
            <p className="text-xs font-semibold tracking-wide text-destructive uppercase">Trước khi sửa</p>
            <p className="mt-1 text-[15px]">{c.before}</p>
          </div>
          <Icon icon={ArrowDown02Icon} size={20} className="self-center text-primary" />
          <div className="rounded-2xl border border-success/30 bg-success/10 p-4">
            <p className="text-xs font-semibold tracking-wide text-success-foreground uppercase">Nên sửa thành</p>
            <p className="mt-1 text-[15px] font-medium">{c.after}</p>
          </div>
          <p className="mt-auto pt-1 text-xs text-muted-foreground">
            Ví dụ minh hoạ. Chỗ trong [ngoặc vuông] là để bạn tự điền bằng thông tin thật của mình.
          </p>
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
