/**
 * Các nấc trục tung cho biểu đồ đếm số việc: số nguyên tròn (bước 1, 2, 5, 10, 20, 50...), bắt đầu từ 0,
 * tối đa khoảng 4-5 nấc và nấc cuối luôn từ giá trị lớn nhất trở lên.
 */
export function niceTicks(max: number): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1];
  const rough = max / 4;
  const pow = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow);
  const ticks = [0];
  while (ticks[ticks.length - 1]! < max) ticks.push(ticks[ticks.length - 1]! + step);
  return ticks;
}
