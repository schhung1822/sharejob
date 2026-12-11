import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ArrowLeft01Icon, ArrowRight01Icon, SparklesIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { ArticleToc, ReadingProgress, ShareButtons } from "@/components/handbook/article-client";
import { ArticleCard, ArticleCover, ArticleMeta } from "@/components/handbook/parts";
import { extractToc, handbookHref, toHandbookSummary, type HandbookSummary } from "@/lib/handbook";
import { getHandbookArticle, getHandbookNeighbours } from "@/server/handbook";
import { getSetting } from "@/server/settings";

type Params = Promise<{ slug: string }>;

const ARTICLE_ID = "bai-viet";

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const article = await getHandbookArticle((await params).slug);
  if (!article) return { title: "Không tìm thấy bài viết" };
  return { title: article.title, description: article.excerpt };
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">{children}</p>;
}

function AdjacentLink({ article, direction }: { article: HandbookSummary; direction: "previous" | "next" }) {
  const previous = direction === "previous";
  return (
    <NavLink
      href={handbookHref(article)}
      className={`group flex flex-col gap-2 rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${previous ? "" : "sm:items-end sm:text-right"}`}
    >
      <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
        {previous ? <Icon icon={ArrowLeft01Icon} /> : null}
        {previous ? "Bài trước" : "Bài tiếp theo"}
        {previous ? null : <Icon icon={ArrowRight01Icon} />}
      </span>
      <span className="line-clamp-2 text-base leading-snug font-semibold underline-offset-4 group-hover:underline">
        {article.title}
      </span>
    </NavLink>
  );
}

/** Chi tiết bài viết: đầu bài, nội dung, mục lục + chia sẻ dính bên phải, bài trước/sau, bài liên quan. */
export default async function HandbookArticlePage({ params }: { params: Params }) {
  const { slug } = await params;
  const article = await getHandbookArticle(slug);
  if (!article) notFound();
  const [{ previous, next, related }, site] = await Promise.all([getHandbookNeighbours(slug, 3), getSetting("site")]);

  const summary = toHandbookSummary(article);
  const toc = extractToc(article.body);
  const hasToc = toc.length > 1;
  const url = `${site.url.replace(/\/+$/, "")}${handbookHref(article)}`;
  // Gắn id cho từng tiêu đề "## " theo đúng thứ tự mục lục
  let heading = 0;

  return (
    <>
      <ReadingProgress targetId={ARTICLE_ID} />
      <header className="mx-auto flex w-full max-w-page flex-col gap-6 px-3 pt-6 md:px-4 md:pt-10">
        <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
          <ol className="flex flex-wrap items-center gap-1.5">
            <li>
              <Link href="/cam-nang" prefetch={false} className="hover:text-foreground">
                Cẩm nang xin việc
              </Link>
            </li>
            <li aria-hidden>/</li>
            <li>{article.category.name}</li>
          </ol>
        </nav>
        <div className="flex max-w-4xl flex-col gap-4">
          <ArticleMeta article={summary} />
          <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-4xl lg:text-[2.75rem]">
            {article.title}
          </h1>
          <p className="max-w-3xl text-base leading-relaxed text-muted-foreground md:text-lg">{article.excerpt}</p>
        </div>
        <ArticleCover
          cover={article.cover}
          iconSize={72}
          className="aspect-[16/7] rounded-3xl border md:aspect-[16/5]"
        />
      </header>

      <div className="mx-auto w-full max-w-page px-3 pt-8 pb-10 md:px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:gap-14 lg:pt-12">
        <div className="min-w-0">
          {hasToc ? (
            <details className="group mb-8 rounded-2xl border bg-card lg:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                Mục lục
                <span className="text-xs font-normal text-muted-foreground group-open:hidden">Mở</span>
                <span className="hidden text-xs font-normal text-muted-foreground group-open:inline">Đóng</span>
              </summary>
              <div className="px-4 pb-4">
                <ArticleToc toc={toc} />
              </div>
            </details>
          ) : null}

          <article
            id={ARTICLE_ID}
            className="flex max-w-3xl flex-col gap-5 text-[17px] leading-8 text-foreground/90 [&_h2]:mt-6 [&_h2]:scroll-mt-24 [&_h2]:text-2xl [&_h2]:leading-snug [&_h2]:font-semibold [&_h2]:tracking-tight [&_h2]:text-foreground [&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:pl-6 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:list-disc [&_ul]:pl-6 [&>*:first-child]:mt-0"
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
              }}
            >
              {article.body}
            </ReactMarkdown>
          </article>

          {article.aiAssisted ? (
            <p
              role="note"
              className="mt-8 flex max-w-3xl items-start gap-2 rounded-2xl border border-dashed bg-card/60 px-4 py-3 text-sm text-muted-foreground"
            >
              <Icon icon={SparklesIcon} size={18} className="mt-0.5 text-brand-blue" />
              <span>
                Nội dung được hỗ trợ bởi AI. Đây là hướng dẫn chung - bạn tham khảo và điều chỉnh theo hoàn cảnh của
                mình.
              </span>
            </p>
          ) : null}

          <div className="mt-8 flex max-w-3xl flex-wrap items-center justify-between gap-4 border-t pt-6">
            <ul className="flex flex-wrap gap-1.5" aria-label="Thẻ">
              {article.tags.map((tag) => (
                <li
                  key={tag}
                  className="rounded-4xl bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground"
                >
                  {tag}
                </li>
              ))}
            </ul>
            <div className="flex items-center gap-3 lg:hidden">
              <span className="text-sm text-muted-foreground">Chia sẻ</span>
              <ShareButtons url={url} />
            </div>
          </div>

          {previous || next ? (
            <nav
              aria-label="Bài trước và bài tiếp theo"
              className="mt-8 grid max-w-3xl gap-6 rounded-2xl border bg-card p-5 sm:grid-cols-2 sm:p-6"
            >
              {previous ? (
                <AdjacentLink article={previous} direction="previous" />
              ) : (
                <span className="hidden sm:block" />
              )}
              {next ? <AdjacentLink article={next} direction="next" /> : null}
            </nav>
          ) : null}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 flex flex-col gap-8">
            {hasToc ? (
              <div className="flex flex-col gap-3">
                <Label>Mục lục</Label>
                <nav aria-label="Mục lục">
                  <ArticleToc toc={toc} />
                </nav>
              </div>
            ) : null}
            <div className="flex flex-col gap-3">
              <Label>Chia sẻ</Label>
              <ShareButtons url={url} />
            </div>
          </div>
        </aside>
      </div>

      {related.length ? (
        <section
          aria-labelledby="bai-lien-quan"
          className="mx-auto flex w-full max-w-page flex-col gap-6 px-3 pt-6 md:px-4"
        >
          <div className="reveal flex flex-col gap-2">
            <Label>Đọc tiếp</Label>
            <h2 id="bai-lien-quan" className="text-2xl font-semibold tracking-tight md:text-3xl">
              Bài viết liên quan
            </h2>
          </div>
          <div className="reveal-grid grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((a) => (
              <ArticleCard key={a.slug} article={a} />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
