"use client";

import * as React from "react";
import { ArrowUpRight01Icon, SecurityCheckIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import Counter from "@/components/reactbits/counter";
import ElasticSlider from "@/components/reactbits/elastic-slider";
import SpotlightCard from "@/components/reactbits/spotlight-card";
import { Badge } from "@/components/ui/badge";
import { salaryForFee } from "@/lib/fee-schedule";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { FloatingChip } from "./effects";

const FEE_MIN = 2;
const FEE_MAX = 100;
const FEE_LABEL = "Phí doanh nghiệp trả khi tuyển được một người";
/** Nhân vật 3D minh hoạ "người bạn giới thiệu", cùng bộ với hai khu kia */
const AVATAR = "/brand/avatars/marketing.webp";

/**
 * Ước tính hoa hồng cộng tác viên: phí doanh nghiệp trả × tỉ lệ theo hạng. Tỉ lệ lấy từ
 * Admin › Cài đặt › Phí và hoa hồng. Tính ngay trên trình duyệt, không gửi gì về máy chủ.
 * Dùng SpotlightCard, Counter và ElasticSlider của React Bits.
 */
export function CommissionCalculator({
  ranks,
  salary,
}: {
  ranks: ReadonlyArray<{ name: string; rate: number }>;
  /** Công thức phí gói chuyên viên, quản lý: để nói phí đang chọn ứng với lương khoảng bao nhiêu */
  salary?: { monthsMin: number; monthsMax: number; minFeeMillion: number };
}) {
  const [fee, setFee] = React.useState(30);
  // Mở đầu ở hạng thấp nhất: đó là mức người mới thật sự nhận
  const [picked, setPicked] = React.useState(ranks[0]!.name);
  const rank = ranks.find((r) => r.name === picked) ?? ranks[0]!;
  const top = ranks[ranks.length - 1]!;
  const amount = Math.round(fee * rank.rate) / 100;
  const salaryMillion =
    salary && fee >= salary.minFeeMillion ? salaryForFee(fee, salary.monthsMin, salary.monthsMax) : null;

  return (
    <figure className="relative flex flex-col gap-2 sm:px-3 sm:pt-10">
      <div className="relative sm:pb-9">
        <SpotlightCard
          // Màu nền và viền theo giao diện sáng/tối đặt ở .calc-card, không chọn bằng JavaScript để khỏi lệch lúc tải
          theme="light"
          spotlightColor="#5b78c9"
          intensity={0.3}
          spotlightSize={340}
          borderGlow={1}
          proximity={120}
          className="calc-card rounded-2xl! p-0! text-card-foreground"
        >
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-4">
            <h2 className="text-lg font-semibold">Ước tính hoa hồng</h2>
            <Badge className="bg-warning/20 text-warning-foreground">Mức dự kiến</Badge>
          </div>

          {/* Khung số tiền: cùng nền ghi xanh với thẻ ứng viên, có nhân vật đứng bên phải */}
          <div className="calc-stage relative mx-3 overflow-hidden rounded-xl">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={AVATAR}
              alt=""
              draggable={false}
              className="pointer-events-none absolute right-0 bottom-0 h-[96%] w-auto select-none sm:right-2"
            />
            <output className="relative flex min-h-40 flex-col justify-center p-4 pr-24 sm:min-h-44 sm:p-5 sm:pr-40">
              <span className="text-sm font-medium text-muted-foreground">Bạn nhận khoảng</span>
              <Counter
                value={amount}
                locale="vi-VN"
                format={{ maximumFractionDigits: 2 }}
                suffix={<span className="ml-1.5 text-[0.42em] font-semibold text-muted-foreground"> triệu</span>}
                fontSize="clamp(2.75rem, 7vw, 4rem)"
                fontWeight={700}
                textColor="var(--primary)"
                className="my-0.5 self-start leading-none tracking-tight"
              />
              <span className="text-xs text-muted-foreground">
                {formatNumber(rank.rate, 1)}% của {formatNumber(fee)} triệu phí dịch vụ
                <span className="block">Chi theo mốc doanh nghiệp đã trả · trước thuế · chương trình chưa mở</span>
              </span>
            </output>
          </div>

          <div className="flex flex-col gap-5 px-5 py-5">
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Hạng của bạn</legend>
              <div className="calc-tint grid grid-cols-5 gap-1 rounded-xl border p-1">
                {ranks.map((r) => {
                  const on = r.name === rank.name;
                  return (
                    <label
                      key={r.name}
                      className={cn(
                        "flex cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-2 text-center transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
                        on ? "bg-card shadow-sm ring-1 ring-primary/40" : "text-muted-foreground hover:bg-card/70",
                      )}
                    >
                      <input
                        type="radio"
                        name="hoa-hong-hang"
                        value={r.name}
                        checked={on}
                        onChange={() => setPicked(r.name)}
                        className="sr-only"
                      />
                      <span className="text-[13px] leading-tight font-semibold">{r.name}</span>
                      <span className={cn("tabular text-xs", on && "font-bold text-primary")}>
                        {formatNumber(r.rate, 1)}%
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex flex-col gap-1">
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span aria-hidden className="font-semibold">
                  {FEE_LABEL}
                </span>
                <span className="tabular calc-tint rounded-lg border px-2.5 py-1 font-bold whitespace-nowrap">
                  {formatNumber(fee)} triệu
                </span>
              </p>
              {salaryMillion ? (
                <p className="tabular text-xs text-muted-foreground">
                  Với chuyên viên, quản lý: phí {formatNumber(fee)} triệu ứng với lương khoảng{" "}
                  {formatNumber(salaryMillion)} triệu/tháng.
                </p>
              ) : null}
              <ElasticSlider
                value={fee}
                startingValue={FEE_MIN}
                maxValue={FEE_MAX}
                isStepped
                stepSize={1}
                onChange={(value) => setFee(Math.round(value))}
                formatValue={(value) => `${Math.round(value)} triệu đồng`}
                ariaLabel={FEE_LABEL}
                leftIcon={<span className="tabular text-xs">{FEE_MIN}</span>}
                rightIcon={<span className="tabular text-xs">{FEE_MAX}</span>}
                valuePosition="none"
                thumb
                thickness={8}
                activeThickness={14}
                restOpacity={1}
                maxStretch={36}
                rangeColor="var(--primary)"
                trackColor="color-mix(in oklab, #8a9cd0 30%, var(--card))"
                iconColor="var(--muted-foreground)"
                className="w-full!"
              />
            </div>
          </div>

          <p className="calc-tint flex items-center gap-3 border-t px-5 py-3.5 text-sm">
            <span
              aria-hidden
              className="bg-brand-gradient flex size-8 shrink-0 items-center justify-center rounded-lg text-white"
            >
              <Icon icon={ArrowUpRight01Icon} size={17} />
            </span>
            {rank.name === top.name ? (
              <span>Đây là hạng cao nhất của chương trình.</span>
            ) : (
              <span>
                Lên hạng {top.name}, cùng mức phí này bạn nhận khoảng{" "}
                <strong className="tabular whitespace-nowrap text-primary">
                  {formatNumber((fee * top.rate) / 100, 2)} triệu
                </strong>
              </span>
            )}
          </p>
        </SpotlightCard>
      </div>

      {/* Thẻ bay quanh bảng, như ở hai khu kia */}
      <div aria-hidden className="float-slow pointer-events-none absolute top-0 right-0 z-10 hidden sm:block">
        <div className="calc-card flex items-center gap-2.5 rounded-[10px] border bg-card py-1.5 pr-4 pl-1.5">
          <span className="calc-stage size-10 overflow-hidden rounded-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={AVATAR} alt="" className="size-full origin-[50%_14%] scale-[1.35] object-cover object-top" />
          </span>
          <span className="flex flex-col leading-tight">
            <span className="text-[13px] font-semibold">Người bạn giới thiệu</span>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-[#059669]" /> Đã đi làm
            </span>
          </span>
        </div>
      </div>
      <FloatingChip icon={SecurityCheckIcon} className="bottom-5 left-0 hidden sm:block">
        Ứng viên đồng ý rồi mới gửi hồ sơ
      </FloatingChip>

      <figcaption className="text-center text-[11px] text-muted-foreground sm:text-right sm:pr-1">
        Hình minh hoạ, người trong hình không có thật.
      </figcaption>
    </figure>
  );
}
