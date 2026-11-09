import { previousRange, rangeFromDays, vnDay, type DateRange } from "@/server/tracking/stats";

export const PRESETS = [
  { key: "today", label: "Hôm nay", days: 1 },
  { key: "7d", label: "7 ngày qua", days: 7 },
  { key: "28d", label: "28 ngày qua", days: 28 },
  { key: "90d", label: "90 ngày qua", days: 90 },
] as const;

export type RangeParams = { range?: string; from?: string; to?: string; compare?: string };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function resolveRange(sp: RangeParams): {
  current: DateRange;
  previous: DateRange | null;
  key: string;
  label: string;
  compare: boolean;
  query: string;
} {
  const today = vnDay(new Date());
  const compare = sp.compare !== "0";
  let key = sp.range ?? "28d";
  let fromDay: string;
  let toDay: string;
  const validDay = (d: string | undefined): d is string => Boolean(d && DAY_RE.test(d) && !Number.isNaN(Date.parse(d)));
  if (key === "custom" && validDay(sp.from) && validDay(sp.to) && sp.from <= sp.to) {
    fromDay = sp.from;
    toDay = sp.to > today ? today : sp.to;
    // giới hạn 400 ngày
    const span = (Date.parse(toDay) - Date.parse(fromDay)) / 86_400_000;
    if (span > 400) fromDay = new Date(Date.parse(toDay) - 400 * 86_400_000).toISOString().slice(0, 10);
  } else {
    const preset = PRESETS.find((p) => p.key === key) ?? PRESETS[2];
    key = preset.key;
    toDay = today;
    fromDay = new Date(Date.parse(today) - (preset.days - 1) * 86_400_000).toISOString().slice(0, 10);
  }
  const current = rangeFromDays(fromDay, toDay);
  const label =
    key === "custom" ? `${fmtDay(fromDay)} - ${fmtDay(toDay)}` : (PRESETS.find((p) => p.key === key)?.label ?? "");
  const q = new URLSearchParams();
  q.set("range", key);
  if (key === "custom") {
    q.set("from", fromDay);
    q.set("to", toDay);
  }
  if (!compare) q.set("compare", "0");
  return { current, previous: compare ? previousRange(current) : null, key, label, compare, query: q.toString() };
}

export function fmtDay(day: string): string {
  const [y, m, d] = day.split("-");
  return `${d}/${m}/${y}`;
}

/** Biến động so với kỳ trước. */
export function delta(cur: number, prev: number | null | undefined): number | null {
  if (prev === null || prev === undefined) return null;
  if (prev === 0) return cur === 0 ? 0 : null;
  return (cur - prev) / prev;
}

/** "1 phút 05 giây" */
export function fmtEngagement(ms: number): string {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  if (m === 0) return `${s} giây`;
  return `${m} phút ${String(s).padStart(2, "0")} giây`;
}
