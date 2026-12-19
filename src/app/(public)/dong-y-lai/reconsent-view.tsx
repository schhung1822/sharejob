import Link from "next/link";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { splitChangeSummary } from "@/lib/change-summary";

export type PendingDoc = { key: string; title: string; version: string; summary: string | null; path: string };

/** Một văn bản cần đồng ý lại: tên, phiên bản, link toàn văn; tóm tắt thay đổi gập lại, mở ra có khung cuộn riêng. */
function DocRow({ doc }: { doc: PendingDoc }) {
  const parts = splitChangeSummary(doc.summary);
  return (
    <li className="flex flex-col gap-2 p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{doc.title}</p>
          <p className="text-xs text-muted-foreground">Phiên bản {doc.version}</p>
        </div>
        <Link href={doc.path} target="_blank" className="-my-1 shrink-0 py-1 text-sm font-semibold text-primary">
          Xem toàn văn
        </Link>
      </div>
      {parts.length ? (
        <details className="group">
          <summary className="flex cursor-pointer list-none flex-col gap-1 rounded-lg text-[13px] leading-relaxed outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
            <span className="line-clamp-2 text-muted-foreground group-open:hidden">{parts[0]!.text}</span>
            <span className="flex items-center gap-1 font-medium text-foreground">
              <span className="group-open:hidden">Xem tóm tắt thay đổi</span>
              <span className="hidden group-open:inline">Thu gọn tóm tắt</span>
              <HugeiconsIcon
                icon={ArrowDown01Icon}
                strokeWidth={2}
                className="size-4 transition-transform group-open:rotate-180"
              />
            </span>
          </summary>
          <div
            role="region"
            aria-label={`Tóm tắt thay đổi: ${doc.title}`}
            tabIndex={0}
            className="mt-2 flex max-h-56 flex-col gap-3 overflow-y-auto rounded-xl bg-muted/60 p-3 text-[13px] leading-relaxed text-muted-foreground"
          >
            {parts.map((part, i) => (
              <div key={i}>
                {part.version ? <p className="font-semibold text-foreground">Từ bản {part.version}</p> : null}
                <p>{part.text}</p>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </li>
  );
}

export function ReconsentView({ docs, children }: { docs: PendingDoc[]; children: React.ReactNode }) {
  return (
    <div className="flex justify-center px-3 pt-4 pb-6 sm:px-4 sm:pt-8 md:pt-12">
      <section className="glass flex w-full max-w-lg flex-col gap-4 rounded-3xl p-4 sm:p-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Chúng tôi đã cập nhật chính sách</h1>
          <p className="text-sm text-muted-foreground">Bạn cần đồng ý phiên bản mới để tiếp tục sử dụng dịch vụ.</p>
        </div>
        <ul className="divide-y rounded-2xl border bg-card">
          {docs.map((doc) => (
            <DocRow key={doc.key} doc={doc} />
          ))}
        </ul>
        {children}
      </section>
    </div>
  );
}
