import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArticleImage } from "@/components/article/article-image";
import { ARTICLE_PROSE } from "@/components/article/article-prose";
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
    <article id={id} className={cn(ARTICLE_PROSE, "max-w-3xl", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }) => <h2 id={toc[heading++]?.id}>{children}</h2>,
          // Ảnh đứng riêng một đoạn thành hình có chú thích (figure không được nằm trong thẻ p)
          p: ({ node, children }) => {
            const only = node?.children.length === 1 ? node.children[0] : undefined;
            if (only?.type !== "element" || only.tagName !== "img") return <p>{children}</p>;
            const { src, alt, title } = only.properties;
            return <ArticleImage src={String(src ?? "")} alt={String(alt ?? "")} caption={String(title ?? "")} />;
          },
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
