import * as React from "react";
import { Alert02Icon, ArrowRight01Icon, Notification03Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { RichBlocks } from "@/components/jobs/rich-blocks";
import { formatDate } from "@/lib/format";
import { NOTICE_LEVEL_LABELS, hasNoticeBody, noticeLevelOf } from "@/lib/notice";
import { parseRichText } from "@/lib/rich-text";
import { cn } from "@/lib/utils";

/**
 * Hình dạng một thông báo trong trung tâm thông báo. Dùng chung cho popup ở góc web và bản xem trước trong Admin,
 * nên người soạn thấy đúng thứ người đọc sẽ thấy.
 */
export type InboxNotice = {
  id: string;
  title: string;
  /** Nội dung đầy đủ (markdown rút gọn); rỗng nghĩa là thông báo chỉ có tiêu đề. */
  content: string;
  /** Đoạn tóm tắt dưới tiêu đề trong danh sách (xem `noticePreview`). */
  preview: string;
  level: string;
  /** ISO */
  date: string;
};

const TONE = {
  info: "bg-brand-blue/10 text-brand-blue-foreground",
  warning: "bg-warning/20 text-warning-foreground",
} as const;

/** Ô biểu tượng theo mức độ. */
export function NoticeTile({ level, className }: { level: string; className?: string }) {
  const lv = noticeLevelOf(level);
  return (
    <span
      aria-hidden="true"
      className={cn("flex size-10 shrink-0 items-center justify-center rounded-2xl", TONE[lv], className)}
    >
      <Icon icon={lv === "warning" ? Alert02Icon : Notification03Icon} size={20} />
    </span>
  );
}

export function NoticeLevelChip({ level, className }: { level: string; className?: string }) {
  const lv = noticeLevelOf(level);
  return (
    <span
      className={cn(
        "inline-flex h-5.5 items-center rounded-4xl px-2 text-xs font-semibold whitespace-nowrap",
        TONE[lv],
        className,
      )}
    >
      {NOTICE_LEVEL_LABELS[lv]}
    </span>
  );
}

/**
 * Một dòng trong danh sách. Có nội dung chi tiết thì là nút bấm (mở trang chi tiết), chỉ có tiêu đề thì là dòng tĩnh và
 * tiêu đề hiện đủ (không cắt) vì không còn nơi nào khác để đọc.
 */
export function NoticeRow({
  notice,
  isNew = false,
  onOpen,
  buttonRef,
  className,
}: {
  notice: InboxNotice;
  isNew?: boolean;
  onOpen?: () => void;
  buttonRef?: React.Ref<HTMLButtonElement>;
  className?: string;
}) {
  const hasBody = hasNoticeBody(notice.content);
  const inner = (
    <>
      <NoticeTile level={notice.level} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start gap-2">
          <span className={cn("text-sm leading-snug font-semibold wrap-anywhere", hasBody && "line-clamp-2")}>
            {notice.title}
          </span>
        </span>
        {hasBody && notice.preview ? (
          <span className="line-clamp-2 text-[13px] leading-snug text-muted-foreground">{notice.preview}</span>
        ) : null}
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <time dateTime={notice.date}>{formatDate(notice.date)}</time>
          {noticeLevelOf(notice.level) === "warning" ? <NoticeLevelChip level="warning" /> : null}
          {isNew ? <span className="rounded-4xl bg-primary/10 px-2 py-0.5 font-medium text-primary">Mới</span> : null}
        </span>
      </span>
      {hasBody ? (
        <Icon
          icon={ArrowRight01Icon}
          size={18}
          className="shrink-0 self-center text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground motion-reduce:transition-none"
        />
      ) : null}
    </>
  );
  const base = "flex w-full gap-3 px-4 py-3.5 text-left";
  if (!hasBody || !onOpen) return <div className={cn(base, className)}>{inner}</div>;
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onOpen}
      aria-label={`Xem chi tiết: ${notice.title}${isNew ? ", mới" : ""}${noticeLevelOf(notice.level) === "warning" ? ", cảnh báo" : ""}`}
      className={cn(
        base,
        "group transition-colors outline-none hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset",
        className,
      )}
    >
      {inner}
    </button>
  );
}

/** Trang chi tiết: tiêu đề, mức độ, ngày và toàn bộ nội dung. */
export function NoticeDetailView({
  notice,
  className,
  headingLevel = 2,
}: {
  notice: InboxNotice;
  className?: string;
  /** Cấp tiêu đề của thông báo: 2 trong popup, thấp hơn khi nằm trong hộp thoại đã có tiêu đề riêng (bản xem trước). */
  headingLevel?: 2 | 4;
}) {
  const Heading = headingLevel === 4 ? "h4" : "h2";
  return (
    <article className={cn("flex flex-col gap-4", className)}>
      <header className="flex flex-col gap-3">
        <div className="flex items-center gap-3">
          <NoticeTile level={notice.level} />
          <div className="flex min-w-0 flex-col items-start gap-1">
            <NoticeLevelChip level={notice.level} />
            <time dateTime={notice.date} className="text-xs text-muted-foreground">
              Đăng ngày {formatDate(notice.date)}
            </time>
          </div>
        </div>
        <Heading className="text-lg leading-snug font-semibold wrap-anywhere">{notice.title}</Heading>
      </header>
      {hasNoticeBody(notice.content) ? (
        <div className="border-t pt-4">
          <RichBlocks blocks={parseRichText(notice.content)} />
        </div>
      ) : null}
    </article>
  );
}
