import { SaveHeadhuntButton } from "./headhunt-client";

/**
 * Việc đã lưu nhưng không còn trong danh sách đang mở (đã dừng, hết hạn, hoặc kênh hay chương trình đang đóng): chỉ còn tên
 * việc, công ty và nút bỏ lưu. Bỏ lưu luôn làm được, kể cả khi kênh đóng.
 */
export function StoppedSaves({
  rows,
  title,
  channel,
}: {
  rows: { id: string; title: string; company: string }[];
  title: string;
  channel?: "headhunt" | "affiliate";
}) {
  if (!rows.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-base font-semibold">{title}</h2>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {rows.map((j) => (
          <li key={j.id} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
            <span className="flex min-w-0 flex-col">
              <span className="font-medium break-words">{j.title}</span>
              <span className="text-muted-foreground wrap-anywhere">{j.company}</span>
            </span>
            <SaveHeadhuntButton postingId={j.id} title={j.title} saved channel={channel} />
          </li>
        ))}
      </ul>
    </section>
  );
}
