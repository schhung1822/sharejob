import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import type { TocItem } from "@/lib/handbook";

/**
 * Nội dung bài dài (cẩm nang, văn bản pháp lý): markdown an toàn (không cho HTML thô), mỗi tiêu đề "## " gắn id
 * theo đúng thứ tự mục lục `toc` (tạo bằng `extractToc`), có kiểu cho bảng, trích dẫn, mã và đường kẻ.
 * `id` là đích của thanh tiến độ đọc.
 */
export function ArticleBody({
  id,
  body,
  toc,
  className,
}: {
  id: string;
  body: string;
  toc: TocItem[];
  className?: string;
}) {
  // Gắn id cho từng tiêu đề "## " theo đúng thứ tự mục lục
  let heading = 0;
  return (
    <article
      id={id}
      className={cn(
        "flex max-w-3xl flex-col gap-5 text-[17px] leading-8 text-foreground/90",
        "[&_h2]:mt-6 [&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:leading-snug [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground",
        "[&_h3]:mt-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-foreground",
        "[&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6",
        "[&_strong]:font-semibold [&_strong]:text-foreground",
        "[&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
        "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em]",
        "[&_hr]:my-4 [&>*:first-child]:mt-0",
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => <h2 id={toc[heading++]?.id}>{children}</h2>,
          a: ({ href, children }) => (
            <a href={href} className="font-medium text-primary underline-offset-4 hover:underline">
              {children}
            </a>
          ),
          // Bảng rộng cuộn ngang trong khung, không làm vỡ bố cục trên điện thoại
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-xl border bg-card">
              <table className="w-full border-collapse text-[15px] leading-6">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-muted/70">{children}</thead>,
          th: ({ children }) => (
            <th className="border-b px-4 py-2.5 text-left text-sm font-semibold text-foreground">{children}</th>
          ),
          td: ({ children }) => <td className="border-t px-4 py-2.5 align-top">{children}</td>,
        }}
      >
        {body}
      </ReactMarkdown>
    </article>
  );
}
