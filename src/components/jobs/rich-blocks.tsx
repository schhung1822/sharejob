import * as React from "react";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import type { Inline, RichBlock } from "@/lib/rich-text";

/** Chữ có đậm / nghiêng. Xuống dòng trong đoạn thành <br>. Chỉ phần tử React, không có đường nào chèn HTML. */
function Text({ inline }: { inline: Inline[] }) {
  return (
    <>
      {inline.map((s, i) => {
        const parts = s.text.split("\n").flatMap((line, n) => (n ? [<br key={`b${n}`} />, line] : [line]));
        let node: React.ReactNode = parts;
        if (s.italic) node = <em>{node}</em>;
        if (s.bold) node = <strong className="font-semibold text-foreground">{node}</strong>;
        return <React.Fragment key={i}>{node}</React.Fragment>;
      })}
    </>
  );
}

const blank = (inline: Inline[]) => inline.every((s) => !s.text.trim());

/** Bỏ khối rỗng (dòng `### ` hay `- ` không có chữ) để không sinh tiêu đề hoặc dấu tích trống. */
function hasText(b: RichBlock): boolean {
  return b.type === "p" || b.type === "h" ? !blank(b.inline) : b.items.some((item) => !blank(item));
}

/**
 * Nội dung tin tuyển dụng đã tách khối (`parseRichText`): đoạn văn, tiêu đề nhỏ, danh sách gạch đầu dòng (dấu tích) và
 * danh sách đánh số. Chạy được ở máy chủ lẫn trình duyệt.
 */
export function RichBlocks({ blocks }: { blocks: RichBlock[] }) {
  return (
    <div className="flex flex-col gap-3.5 text-[15px] leading-relaxed">
      {blocks.filter(hasText).map((b, i) => {
        if (b.type === "p")
          return (
            <p key={i} className="break-words">
              <Text inline={b.inline} />
            </p>
          );
        if (b.type === "h")
          return (
            <h3 key={i} className="mt-1 text-base font-semibold text-foreground first:mt-0">
              <Text inline={b.inline} />
            </h3>
          );
        if (b.type === "ul")
          return (
            // role="list": Safari bỏ ngữ nghĩa danh sách khi CSS tắt dấu đầu dòng
            <ul key={i} role="list" className="flex flex-col gap-2.5">
              {b.items
                .filter((item) => !blank(item))
                .map((item, n) => (
                  <li key={n} className="flex gap-2.5">
                    <Icon icon={CheckmarkCircle02Icon} size={18} className="mt-1 shrink-0 text-success-foreground" />
                    <span className="min-w-0 break-words">
                      <Text inline={item} />
                    </span>
                  </li>
                ))}
            </ul>
          );
        return (
          <ol key={i} role="list" className="flex flex-col gap-2.5">
            {b.items
              .filter((item) => !blank(item))
              .map((item, n) => (
                <li key={n} className="flex gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary tabular-nums"
                  >
                    {n + 1}
                  </span>
                  <span className="min-w-0 break-words">
                    <span className="sr-only">{n + 1}. </span>
                    <Text inline={item} />
                  </span>
                </li>
              ))}
          </ol>
        );
      })}
    </div>
  );
}
