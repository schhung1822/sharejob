"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Calendar03Icon } from "@hugeicons/core-free-icons";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";

const OPTIONS = [
  { key: "today", label: "Hôm nay" },
  { key: "7d", label: "7 ngày qua" },
  { key: "28d", label: "28 ngày qua" },
  { key: "90d", label: "90 ngày qua" },
  { key: "custom", label: "Tuỳ chọn" },
];

/** Bộ chọn khoảng ngày + so sánh kỳ trước (một hàng phía trên biểu đồ). */
export function RangePicker({
  value,
  from,
  to,
  compare,
  showCompare = true,
}: {
  value: string;
  from: string;
  to: string;
  compare: boolean;
  showCompare?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [range, setRange] = React.useState(value);
  const [f, setF] = React.useState(from);
  const [t, setT] = React.useState(to);

  const push = (patch: Record<string, string | null>) => {
    const q = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) q.delete(k);
      else q.set(k, v);
    }
    router.push(`${pathname}?${q.toString()}`);
  };

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="range-select" className="text-xs text-muted-foreground">
          Khoảng thời gian
        </Label>
        <Select
          value={range}
          onValueChange={(v) => {
            setRange(v);
            if (v !== "custom") push({ range: v, from: null, to: null });
          }}
        >
          <SelectTrigger id="range-select" className="h-10 min-w-44">
            <Icon icon={Calendar03Icon} />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPTIONS.map((o) => (
              <SelectItem key={o.key} value={o.key}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {range === "custom" ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            push({ range: "custom", from: f, to: t });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="range-from" className="text-xs text-muted-foreground">
              Từ ngày
            </Label>
            <Input id="range-from" type="date" value={f} onChange={(e) => setF(e.target.value)} className="w-40" />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="range-to" className="text-xs text-muted-foreground">
              Đến ngày
            </Label>
            <Input id="range-to" type="date" value={t} onChange={(e) => setT(e.target.value)} className="w-40" />
          </div>
          <Button type="submit" variant="outline" size="lg">
            Áp dụng
          </Button>
        </form>
      ) : null}
      {showCompare ? (
        <label htmlFor="range-compare" className="flex h-10 cursor-pointer items-center gap-2 text-sm">
          <Switch id="range-compare" checked={compare} onCheckedChange={(v) => push({ compare: v ? null : "0" })} />
          So sánh kỳ trước
        </label>
      ) : null}
    </div>
  );
}
