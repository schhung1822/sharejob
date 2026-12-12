import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { HeroTiles } from "@/components/landing/hero-backgrounds";
import { Eyebrow } from "@/components/landing/parts";
import { NotFoundFolder } from "@/components/not-found-folder";
import { Button } from "@/components/ui/button";

/**
 * Nội dung trang 404 dùng chung cho khu công khai (đã có thanh đầu trang) và đường dẫn lạ (đứng một mình, `standalone`).
 * Nền gạch đứng yên; gợi ý trang nằm trong thư mục Folder Float.
 */
export function NotFoundView({ standalone = false }: { standalone?: boolean }) {
  return (
    <section aria-labelledby="khong-tim-thay" className="relative isolate">
      <HeroTiles center still />
      {standalone ? (
        <header className="mx-auto flex max-w-page px-4 pt-5 md:px-6">
          <Link
            href="/"
            aria-label="sharejob.vn - trang chủ"
            className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Logo height={32} />
          </Link>
        </header>
      ) : null}
      <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 pt-12 pb-20 text-center md:pt-20 md:pb-28">
        <Eyebrow dot>Lỗi 404</Eyebrow>
        <h1 id="khong-tim-thay" className="text-4xl font-bold tracking-tight text-balance md:text-6xl">
          Không tìm thấy <span className="text-brand-gradient">trang bạn cần</span>
        </h1>
        <p className="max-w-xl text-base text-pretty text-muted-foreground md:text-lg">
          Đường dẫn có thể đã đổi, hoặc tin tuyển dụng đã hết hạn hay đã được gỡ. Chọn một trang trong thư mục bên dưới
          nhé.
        </p>
        <NotFoundFolder />
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild variant="brand" size="lg" className="h-12 px-6 text-base">
            <Link href="/">Về trang chủ</Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="h-12 bg-card px-6 text-base">
            <Link href="/viec-lam">Xem việc làm</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
