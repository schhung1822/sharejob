"use client";

import * as React from "react";
import Link from "next/link";
import { PauseIcon, PlayIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { jobsHref, type JobCompany } from "@/lib/jobboard";
import { CompanyAvatar } from "./job-card";

/**
 * Dải logo nhà tuyển dụng chạy ngang. Danh sách được lặp 2 lần để chạy liền mạch (bản lặp ẩn với trình đọc
 * màn hình và bàn phím). Dừng khi rê chuột, khi focus, hoặc khi bấm nút tạm dừng. Người dùng chọn giảm
 * chuyển động thì dải đứng yên, cuộn ngang được và không hiện bản lặp.
 */
export function LogoMarquee({ companies }: { companies: JobCompany[] }) {
  const [paused, setPaused] = React.useState(false);
  if (companies.length < 4) return null;
  const row = (duplicate: boolean) =>
    companies.map((c) => (
      <li key={`${duplicate ? "b" : "a"}-${c.slug}`} aria-hidden={duplicate || undefined}>
        <Link
          href={jobsHref({ company: c.slug })}
          prefetch={false}
          tabIndex={duplicate ? -1 : undefined}
          className="flex items-center gap-3 rounded-2xl border bg-card py-2 pr-4 pl-2 outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <CompanyAvatar name={c.name} logo={c.logo} mark={c.mark} size={40} />
          <span className="text-sm font-medium whitespace-nowrap">{c.name}</span>
        </Link>
      </li>
    ));
  return (
    <section aria-label="Nhà tuyển dụng đang tuyển" className="flex items-center gap-2">
      <div className="marquee min-w-0 flex-1" data-paused={paused || undefined}>
        <ul className="marquee-track flex w-max gap-3 p-1">
          {row(false)}
          {row(true)}
        </ul>
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="shrink-0 motion-reduce:hidden"
        aria-label={paused ? "Chạy tiếp dải logo" : "Tạm dừng dải logo"}
        onClick={() => setPaused((v) => !v)}
      >
        <Icon icon={paused ? PlayIcon : PauseIcon} />
      </Button>
    </section>
  );
}
