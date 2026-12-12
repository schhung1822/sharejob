import Link from "next/link";
import type { LegalType } from "@prisma/client";
import {
  ArrowRight01Icon,
  File01Icon,
  Megaphone01Icon,
  Settings02Icon,
  SecurityCheckIcon,
  SparklesIcon,
} from "@hugeicons/core-free-icons";
import { ArticleBody } from "@/components/article/article-body";
import { ArticleToc, MobileToc, ReadingProgress } from "@/components/handbook/article-client";
import { Icon, type IconType } from "@/components/icon";
import { extractToc, readingMinutes } from "@/lib/handbook";
import { stripLegalHeader } from "@/lib/legal-doc";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LEGAL_META } from "@/server/legal";

const ARTICLE_ID = "van-ban";

const ICONS: Record<LegalType, IconType> = {
  TERMS: File01Icon,
  PRIVACY: SecurityCheckIcon,
  COOKIE: Settings02Icon,
  AI_NOTICE: SparklesIcon,
  MARKETING: Megaphone01Icon,
};

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[11px] font-medium tracking-[0.18em] text-muted-foreground uppercase">{children}</p>;
}

function Chip({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-4xl border px-3 py-1 text-xs font-medium",
        strong ? "border-primary/30 bg-primary/10 text-primary" : "bg-card text-muted-foreground",
      )}
    >
      {children}
    </span>
  );
}

/** Khối đầu trang: đường dẫn, tên văn bản, mô tả và các thông tin phiên bản. */
export function LegalHeader({
  type,
  chips,
  children,
}: {
  type: LegalType;
  chips?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const meta = LEGAL_META[type];
  return (
    <header className="mx-auto w-full max-w-page px-3 pt-6 md:px-4 md:pt-10">
      <div className="relative isolate overflow-hidden rounded-3xl border bg-linear-to-br from-primary/10 via-card to-brand-blue/10 p-6 md:p-10">
        <Icon
          icon={ICONS[type]}
          size={220}
          className="pointer-events-none absolute -right-6 -bottom-8 -z-10 hidden text-primary/10 md:block"
        />
        <div className="flex max-w-3xl flex-col gap-4">
          <nav aria-label="Đường dẫn" className="text-sm text-muted-foreground">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/" prefetch={false} className="hover:text-foreground">
                  Trang chủ
                </Link>
              </li>
              <li aria-hidden>/</li>
              <li>Pháp lý</li>
            </ol>
          </nav>
          <h1 className="text-3xl leading-tight font-semibold tracking-tight text-balance md:text-4xl lg:text-[2.75rem]">
            {meta.title}
          </h1>
          <p className="max-w-2xl text-base leading-relaxed text-muted-foreground md:text-lg">{meta.description}</p>
          {chips ? <div className="flex flex-wrap items-center gap-2">{chips}</div> : null}
        </div>
      </div>
      {children}
    </header>
  );
}

export type LegalViewProps = {
  type: LegalType;
  /** Nội dung markdown đã thay biến ({{...}}) */
  content: string;
  doc: { version: string; effectiveAt: Date | null; publishedAt: Date | null; summary: string | null };
  /** Các phiên bản đã công bố, mới nhất trước */
  history: Array<{ version: string; publishedAt: Date | null }>;
  contactEmail: string;
  /** true = người xem đang mở một phiên bản cũ qua ?phien-ban= */
  viewingOld?: boolean;
  /** Khối bổ sung dưới văn bản (vd bảng chọn cookie) */
  children?: React.ReactNode;
};

/** Văn bản pháp lý dạng bài đọc: mục lục dính bên phải có cuộn mượt, lịch sử phiên bản, văn bản liên quan. */
export function LegalView({ type, content: rawContent, doc, history, contactEmail, viewingOld, children }: LegalViewProps) {
  const content = stripLegalHeader(rawContent);
  const meta = LEGAL_META[type];
  const toc = extractToc(content);
  const hasToc = toc.length > 1;
  const effective = formatDate(doc.effectiveAt ?? doc.publishedAt);
  const others = (Object.keys(LEGAL_META) as LegalType[]).filter((t) => t !== type);
  // Văn bản có từ hai phiên bản trở lên thì nêu điểm thay đổi của phiên bản đang xem
  const changeNote = history.length > 1 && doc.summary ? doc.summary : null;

  return (
    <>
      <ReadingProgress targetId={ARTICLE_ID} />
      <LegalHeader
        type={type}
        chips={
          <>
            <Chip strong>Phiên bản {doc.version}</Chip>
            <Chip>Hiệu lực từ {effective}</Chip>
            {hasToc ? <Chip>{toc.length} mục</Chip> : null}
            <Chip>{readingMinutes(content)} phút đọc</Chip>
          </>
        }
      >
        {viewingOld ? (
          <p className="mt-4 rounded-2xl bg-warning/15 px-4 py-3 text-sm text-warning-foreground">
            Bạn đang xem phiên bản cũ {doc.version}.{" "}
            <Link href={meta.path} className="font-semibold underline">
              Xem phiên bản hiện hành
            </Link>
          </p>
        ) : null}
        {changeNote ? (
          <section
            aria-label="Điểm thay đổi"
            className="mt-4 flex flex-col gap-1.5 rounded-2xl border border-primary/30 bg-primary/5 px-5 py-4"
          >
            <p className="text-sm font-semibold text-primary">Có gì mới ở phiên bản {doc.version}</p>
            <p className="text-[15px] text-foreground/90">{changeNote}</p>
          </section>
        ) : null}
      </LegalHeader>

      <div className="mx-auto w-full max-w-page px-3 pt-8 pb-10 md:px-4 lg:grid lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:gap-14 lg:pt-12">
        <div className="min-w-0">
          {hasToc ? <MobileToc toc={toc} className="mb-8 lg:hidden" /> : null}

          <ArticleBody id={ARTICLE_ID} body={content} toc={toc} className="max-w-none" />

          {children ? <div className="mt-10">{children}</div> : null}

          <section
            aria-labelledby="lien-he-van-ban"
            className="mt-10 flex flex-col gap-2 rounded-2xl border bg-card p-5 sm:p-6"
          >
            <h2 id="lien-he-van-ban" className="text-base font-semibold">
              Cần hỏi thêm về văn bản này?
            </h2>
            <p className="text-[15px] text-muted-foreground">
              Gửi email tới{" "}
              <a href={`mailto:${contactEmail}`} className="font-medium text-primary underline-offset-4 hover:underline">
                {contactEmail}
              </a>
              . Chúng tôi phản hồi trong 2 ngày làm việc.
            </p>
          </section>

          {history.length > 1 ? (
            <section
              aria-labelledby="lich-su-phien-ban"
              className="mt-6 rounded-2xl border bg-card p-5 sm:p-6 lg:hidden"
            >
              <h2 id="lich-su-phien-ban" className="mb-3 text-base font-semibold">
                Lịch sử phiên bản
              </h2>
              <VersionList history={history} current={doc.version} path={meta.path} />
            </section>
          ) : null}
        </div>

        <aside className="hidden lg:block">
          <div className="sticky top-24 flex max-h-[calc(100vh-7rem)] flex-col gap-8 overflow-y-auto pr-1">
            {hasToc ? (
              <div className="flex flex-col gap-3">
                <Label>Mục lục</Label>
                <nav aria-label="Mục lục">
                  <ArticleToc toc={toc} />
                </nav>
              </div>
            ) : null}
            {history.length > 1 ? (
              <div className="flex flex-col gap-3">
                <Label>Lịch sử phiên bản</Label>
                <VersionList history={history} current={doc.version} path={meta.path} />
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      <section
        aria-labelledby="van-ban-khac"
        className="mx-auto flex w-full max-w-page flex-col gap-6 px-3 pt-6 md:px-4"
      >
        <div className="flex flex-col gap-2">
          <Label>Pháp lý</Label>
          <h2 id="van-ban-khac" className="text-2xl font-semibold tracking-tight md:text-3xl">
            Các văn bản khác
          </h2>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {others.map((t) => (
            <li key={t}>
              <Link
                href={LEGAL_META[t].path}
                prefetch={false}
                className="group flex h-full flex-col gap-3 rounded-2xl border bg-card p-5 outline-none transition-colors hover:border-primary/50 focus-visible:ring-[3px] focus-visible:ring-ring/50"
              >
                <span className="flex size-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon icon={ICONS[t]} size={20} />
                </span>
                <span className="text-[15px] font-semibold group-hover:underline">{LEGAL_META[t].title}</span>
                <span className="text-sm text-muted-foreground">{LEGAL_META[t].description}</span>
                <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
                  Đọc văn bản <Icon icon={ArrowRight01Icon} size={16} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function VersionList({
  history,
  current,
  path,
}: {
  history: Array<{ version: string; publishedAt: Date | null }>;
  current: string;
  path: string;
}) {
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {history.map((h) => (
        <li key={h.version} className="flex flex-wrap items-baseline gap-x-2">
          {h.version === current ? (
            <span className="font-semibold text-foreground">Phiên bản {h.version}</span>
          ) : (
            <Link
              href={`${path}?phien-ban=${encodeURIComponent(h.version)}`}
              prefetch={false}
              className="font-medium text-primary underline-offset-4 hover:underline"
            >
              Phiên bản {h.version}
            </Link>
          )}
          <span className="text-muted-foreground">· {formatDate(h.publishedAt)}</span>
        </li>
      ))}
    </ul>
  );
}
