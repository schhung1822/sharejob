/** Kiểu chữ của bài dài - dùng chung cho trang công khai (`ArticleBody`) và ô soạn (`ArticleEditor`) để soạn sao hiện vậy. */
export const ARTICLE_PROSE = [
  "flex flex-col gap-5 text-[17px] leading-8 text-foreground/90",
  "[&_h2]:mt-6 [&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:leading-snug [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground",
  "[&_h3]:mt-2 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-foreground",
  "[&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:pl-6",
  "[&_strong]:font-semibold [&_strong]:text-foreground",
  "[&_blockquote]:border-l-2 [&_blockquote]:pl-4 [&_blockquote]:text-muted-foreground",
  "[&_code]:rounded [&_code]:bg-muted [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em]",
  "[&_figure]:my-2 [&_figure]:flex [&_figure]:flex-col [&_figure]:items-center [&_figure]:gap-2.5",
  "[&_figure_img]:h-auto [&_figure_img]:w-full [&_figure_img]:rounded-2xl [&_figure_img]:bg-muted",
  "[&_figcaption]:max-w-[60ch] [&_figcaption]:text-center [&_figcaption]:text-sm [&_figcaption]:leading-6 [&_figcaption]:text-balance [&_figcaption]:text-muted-foreground",
  "[&_hr]:my-4 [&>*:first-child]:mt-0",
].join(" ");
