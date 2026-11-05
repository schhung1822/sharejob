"use client";

import * as React from "react";
import { formatNumber } from "@/lib/format";
import { getRealtimeStats } from "@/server/tracking/stats-actions";
import { StatusDot } from "@/components/page";

type Data = {
  users: number;
  views: number;
  minutes: Array<{ minutesAgo: number; users: number }>;
  pages: Array<{ path: string; users: number }>;
};

/** Người dùng đang hoạt động trong 30 phút qua - tự làm mới mỗi 30 giây. */
export function Realtime({ initial }: { initial: Data }) {
  const [data, setData] = React.useState<Data>(initial);
  const [hover, setHover] = React.useState<number | null>(null);
  React.useEffect(() => {
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const r = await getRealtimeStats().catch(() => null);
      if (r?.ok) setData(r.data);
    }, 30_000);
    return () => clearInterval(t);
  }, []);
  const max = Math.max(1, ...data.minutes.map((m) => m.users));
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
            <StatusDot tone="success" /> Người dùng trong 30 phút qua
          </span>
          <span className="font-mono text-4xl font-semibold tabular">{formatNumber(data.users)}</span>
        </div>
        <span className="text-right text-xs text-muted-foreground">{formatNumber(data.views)} lượt xem trang</span>
      </div>
      <div className="relative">
        <div
          className="flex h-20 items-end gap-[2px]"
          role="img"
          aria-label="Người dùng theo từng phút trong 30 phút qua"
        >
          {data.minutes.map((m, i) => (
            <div
              key={m.minutesAgo}
              className="relative flex-1 cursor-default"
              style={{ height: "100%" }}
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover(null)}
            >
              <div
                className="absolute inset-x-0 bottom-0 rounded-t-[3px] bg-chart-1"
                style={{ height: `${m.users ? Math.max(6, (m.users / max) * 100) : 2}%`, opacity: m.users ? 1 : 0.25 }}
              />
            </div>
          ))}
        </div>
        {hover !== null ? (
          <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 rounded-xl border bg-popover px-2.5 py-1 text-xs shadow">
            {data.minutes[hover].minutesAgo === 0 ? "Phút này" : `${data.minutes[hover].minutesAgo} phút trước`}:{" "}
            <span className="font-mono">{formatNumber(data.minutes[hover].users)}</span> người dùng
          </div>
        ) : null}
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
          <span>-30 phút</span>
          <span>Bây giờ</span>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-xs font-medium text-muted-foreground">Trang đang được xem nhiều</p>
        {data.pages.length ? (
          data.pages.map((p) => (
            <div key={p.path} className="flex justify-between gap-3 text-sm">
              <span className="truncate font-mono text-[13px]">{p.path}</span>
              <span className="font-mono tabular">{formatNumber(p.users)}</span>
            </div>
          ))
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có ai truy cập trong 30 phút qua.</p>
        )}
      </div>
    </div>
  );
}
