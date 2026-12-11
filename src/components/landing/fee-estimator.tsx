"use client";

import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

const SALARY_MIN = 8;
const SALARY_MAX = 100;

export type FeeRates = {
  proMonthsMin: number;
  proMonthsMax: number;
  proMinMillion: number;
  earlyMinMillion: number;
  earlyMaxMillion: number;
};

const money = (min: number, max: number) =>
  min === max ? `${formatNumber(min, 1)} triệu` : `${formatNumber(min, 1)} - ${formatNumber(max, 1)} triệu`;

/**
 * Ước tính phí tuyển hộ một người. Mức phí lấy từ Admin › Cài đặt › Phí và hoa hồng.
 * Tính ngay trên trình duyệt, không gửi gì về máy chủ.
 */
export function FeeEstimator({ rates }: { rates: FeeRates }) {
  const [senior, setSenior] = React.useState(true);
  const [salary, setSalary] = React.useState(20);
  const fee = (months: number) => Math.max(salary * months, rates.proMinMillion);
  const result = senior
    ? money(fee(rates.proMonthsMin), fee(rates.proMonthsMax))
    : money(rates.earlyMinMillion, rates.earlyMaxMillion);

  return (
    <div className="grid gap-5 rounded-3xl border bg-card p-5 shadow-card-hover md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] md:p-8">
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          <h3 className="text-lg font-semibold">Ước tính phí cho một người</h3>
          <Badge className="bg-warning/20 text-warning-foreground">Mức dự kiến</Badge>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Bạn cần tuyển</legend>
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: true, label: "Chuyên viên, quản lý" },
              { value: false, label: "Thực tập, mới tốt nghiệp" },
            ].map((o) => (
              <label
                key={o.label}
                className={cn(
                  "cursor-pointer rounded-4xl border px-4 py-2 text-sm font-medium transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
                  o.value === senior ? "border-primary bg-primary text-primary-foreground" : "hover:border-primary/50",
                )}
              >
                <input
                  type="radio"
                  name="phi-loai"
                  checked={o.value === senior}
                  onChange={() => setSenior(o.value)}
                  className="sr-only"
                />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
        {senior ? (
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <label htmlFor="phi-luong" className="font-medium">
                Lương mỗi tháng của vị trí
              </label>
              <span className="tabular font-semibold whitespace-nowrap">{formatNumber(salary)} triệu</span>
            </div>
            <input
              id="phi-luong"
              type="range"
              min={SALARY_MIN}
              max={SALARY_MAX}
              value={salary}
              onChange={(e) => setSalary(Number(e.target.value))}
              aria-valuetext={`${salary} triệu đồng một tháng`}
              className="h-6 w-full cursor-pointer accent-primary"
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Nhóm này tính mức phí cố định, không theo lương.</p>
        )}
      </div>
      <output className="bg-market flex flex-col justify-center gap-1 rounded-2xl p-5 text-white">
        <span className="text-sm text-white/80">Phí khi tuyển được người</span>
        <span className="tabular text-3xl font-bold tracking-tight text-(--market-accent) md:text-4xl">{result}</span>
        <span className="text-sm text-white/80">
          {senior ? `Tối thiểu ${formatNumber(rates.proMinMillion, 1)} triệu. ` : ""}Dịch vụ chưa mở, mức có thể thay
          đổi.
        </span>
      </output>
    </div>
  );
}
