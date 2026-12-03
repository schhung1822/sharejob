import Link from "next/link";
import { ArrowRight01Icon, ArrowUpRight01Icon } from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/icon";
import { NavLink } from "@/components/nav-link";
import { handbookHref, type HandbookSummary } from "@/lib/handbook";
import { ArticleCover, ArticleMeta } from "./parts";

/** Khối "Cẩm nang việc làm" ở trang chủ: một bài lớn bên trái, hai bài nằm ngang bên phải. */
export function HomeHandbook({ articles }: { articles: HandbookSummary[] }) {
  const [lead, ...rest] = articles;
  if (!lead) return null;
  const side = rest.slice(0, 2);
  return (
    <section aria-labelledby="cam-nang" className="reveal flex flex-col gap-7">
      <div className="flex flex-col items-center gap-2 text-center">
        <h2 id="cam-nang" className="text-2xl font-semibold tracking-tight md:text-3xl">
          Cẩm nang <span className="text-brand-gradient">việc làm</span>
        </h2>
        <p className="max-w-xl text-[15px] text-pretty text-muted-foreground">
          Hướng dẫn thực hành về viết CV, phỏng vấn và thương lượng lương.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <NavLink
          href={handbookHref(lead)}
          className="group lift flex flex-col rounded-3xl border bg-card p-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
        >
          <ArticleCover cover={lead.cover} iconSize={56} className="aspect-[16/7] rounded-2xl" />
          <div className="flex flex-1 flex-col gap-3 p-4 md:p-5">
            <ArticleMeta article={lead} />
            <h3 className="text-xl leading-snug font-semibold text-balance underline-offset-4 group-hover:underline md:text-2xl">
              {lead.title}
            </h3>
            <p className="line-clamp-3 text-[15px] text-muted-foreground">{lead.excerpt}</p>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-primary">
              Đọc bài viết <Icon icon={ArrowUpRight01Icon} />
            </span>
          </div>
        </NavLink>

        {side.length ? (
          <div className="grid gap-4">
            {side.map((a) => (
              <NavLink
                key={a.slug}
                href={handbookHref(a)}
                className="group lift grid grid-cols-[6.5rem_minmax(0,1fr)] gap-3 rounded-3xl border bg-card p-2.5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-5"
              >
                <ArticleCover cover={a.cover} iconSize={30} className="h-full min-h-32 rounded-2xl" />
                <div className="flex min-w-0 flex-col justify-center gap-2 py-2 pr-2 sm:pr-4">
                  <ArticleMeta article={a} />
                  <h3 className="line-clamp-2 text-base leading-snug font-semibold underline-offset-4 group-hover:underline sm:text-lg">
                    {a.title}
                  </h3>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{a.excerpt}</p>
                </div>
              </NavLink>
            ))}
          </div>
        ) : null}
      </div>

      <div className="flex justify-center">
        <Button asChild variant="outline" size="lg">
          <Link href="/cam-nang" prefetch={false}>
            Xem tất cả bài viết <Icon icon={ArrowRight01Icon} />
          </Link>
        </Button>
      </div>
    </section>
  );
}
