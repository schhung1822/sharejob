/** Thang màu của bản đồ việc làm: 5 lớp theo số việc + lớp 0 cho tỉnh chưa có việc. Hàm thuần - có unit test. */

export type MapClass = 0 | 1 | 2 | 3 | 4 | 5;

/**
 * Ngưỡng trên của lớp 1-4 (lớp 5 = lớn hơn ngưỡng cuối).
 * Chia theo cấp số nhân rồi làm tròn về 1-2-5 vì việc làm tập trung rất mạnh ở vài đô thị:
 * chia đều sẽ dồn gần hết các tỉnh vào lớp nhạt nhất.
 */
export function computeMapBreaks(max: number): number[] {
  if (!Number.isFinite(max) || max <= 5) return [1, 2, 3, 4];
  const nice = (v: number) => {
    const pow = 10 ** Math.floor(Math.log10(v));
    const m = v / pow;
    return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * pow;
  };
  const out: number[] = [];
  for (let k = 1; k <= 4; k++) out.push(Math.max(nice(max ** (k / 5)), (out[k - 2] ?? 0) + 1));
  return out;
}

export function mapClass(count: number, breaks: number[]): MapClass {
  if (!(count > 0)) return 0;
  const i = breaks.findIndex((b) => count <= b);
  return (i === -1 ? 5 : i + 1) as MapClass;
}

/** Nhãn chú giải cho lớp 1-5, vd ["1 - 2", "3 - 10", "11 - 20", "21 - 50", "Trên 50"]. */
export function mapLegendLabels(breaks: number[], format: (n: number) => string = String): string[] {
  const labels = breaks.map((hi, i) => {
    const lo = (breaks[i - 1] ?? 0) + 1;
    return lo === hi ? format(lo) : `${format(lo)} - ${format(hi)}`;
  });
  labels.push(`Trên ${format(breaks[breaks.length - 1] ?? 0)}`);
  return labels;
}

/** Chọn tối đa `limit` điểm có giá trị lớn nhất mà không nằm sát nhau (tránh nhãn đè lên nhau). */
export function pickSpacedLabels<T extends { x: number; y: number; value: number }>(
  points: T[],
  minDistance: number,
  limit: number,
): T[] {
  const picked: T[] = [];
  for (const p of [...points].sort((a, b) => b.value - a.value)) {
    if (picked.length >= limit) break;
    if (p.value <= 0) break;
    if (picked.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= minDistance)) picked.push(p);
  }
  return picked;
}
