import { NextResponse } from "next/server";
import { formatDate } from "@/lib/format";
import { PERSON_METRICS } from "@/lib/partners";
import { loadSharedReport } from "@/server/partners/shared-report";

export const dynamic = "force-dynamic";

/** Ô CSV: luôn đặt trong ngoặc kép; chuỗi giống công thức được vô hiệu hoá trước khi mở bằng bảng tính. */
const cell = (v: string | number) => {
  const s = String(v);
  return `"${(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s).replaceAll('"', '""')}"`;
};

export async function GET(_req: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const report = await loadSharedReport(key);
  if (!report?.stats) return new NextResponse(null, { status: 404 });
  const { partner, before, stats, minGroup } = report;
  const rows: Array<Array<string | number>> = [
    ["Đối tác", partner.name],
    ["Số liệu đến hết ngày", formatDate(new Date(before.getTime() - 1))],
    ["Ngày xuất", formatDate(new Date())],
    [],
    ["Chỉ số", "Giá trị"],
    ["Lượt xem trang đối tác", stats.views],
    ...PERSON_METRICS.map((m) => {
      const n = stats[m.key];
      return [m.label, n === null ? `dưới ${minGroup}` : `từ ${n}`];
    }),
  ];
  const body = `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="bao-cao-${partner.slug}.csv"`,
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
