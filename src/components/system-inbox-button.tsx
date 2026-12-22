"use client";

import * as React from "react";
import {
  ArrowLeft01Icon,
  Call02Icon,
  Cancel01Icon,
  CustomerSupportIcon,
  Notification03Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { NoticeDetailView, NoticeRow, type InboxNotice } from "@/components/notice-views";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { SupportContacts } from "@/lib/support-links";
import { cn } from "@/lib/utils";

export type { InboxNotice };

// Chỉ lưu mã các thông báo đã mở xem, ở trình duyệt, để tắt chấm báo mới
const SEEN_KEY = "aicv_seen_notices";
const CHANGED = "aicv:notices-seen";

const readSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) ?? "";
  } catch {
    return "";
  }
};
const subscribe = (cb: () => void) => {
  window.addEventListener(CHANGED, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(CHANGED, cb);
    window.removeEventListener("storage", cb);
  };
};

/**
 * Nút nổi ở góc dưới bên phải mở popup thông báo vận hành và hai cách liên hệ hỗ trợ.
 * Popup có hai màn: danh sách (tiêu đề + tóm tắt) và chi tiết (bấm một thông báo mới thấy đủ nội dung).
 * `className` chỉnh vị trí theo khu (khu thành viên có thanh tab ở đáy trên màn hẹp).
 */
export function SystemInboxButton({
  notices,
  contacts,
  className,
}: {
  notices: InboxNotice[];
  contacts: SupportContacts;
  className?: string;
}) {
  // Máy chủ chưa biết đã xem gì: coi như đã xem hết để không chớp số đỏ lúc tải trang
  const seen = React.useSyncExternalStore(subscribe, readSeen, () => null);
  const unread = seen === null ? 0 : notices.filter((n) => !seen.split(",").includes(n.id)).length;
  // Danh sách đã xem lúc mở hộp, để nhãn "Mới" còn hiện trong lần mở đó
  const [seenAtOpen, setSeenAtOpen] = React.useState<string[]>([]);
  const [open, setOpen] = React.useState(false);
  // Màn chi tiết: mã thông báo đang đọc (null = màn danh sách) và hướng chuyển để chọn hiệu ứng trượt
  // (null = vừa mở popup, không trượt vì popup đã có hiệu ứng riêng)
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [direction, setDirection] = React.useState<"forward" | "back" | null>(null);
  const active = activeId ? (notices.find((n) => n.id === activeId) ?? null) : null;

  const listRef = React.useRef<HTMLDivElement>(null);
  const backRef = React.useRef<HTMLButtonElement>(null);
  const rowRefs = React.useRef(new Map<string, HTMLButtonElement | null>());
  const lastOpened = React.useRef<string | null>(null);
  const listScroll = React.useRef(0);

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) return;
    // Đặt lại màn ở lúc mở (không phải lúc đóng, kẻo danh sách chớp lại trong khi popup đang mờ dần)
    setActiveId(null);
    setDirection(null);
    lastOpened.current = null;
    listScroll.current = 0;
    setSeenAtOpen(readSeen().split(","));
    try {
      localStorage.setItem(SEEN_KEY, notices.map((n) => n.id).join(","));
      window.dispatchEvent(new Event(CHANGED));
    } catch {
      // Trình duyệt chặn lưu trữ: số báo mới vẫn hiện, popup vẫn đọc được
    }
  }
  function openNotice(id: string) {
    listScroll.current = listRef.current?.scrollTop ?? 0;
    lastOpened.current = id;
    setDirection("forward");
    setActiveId(id);
  }
  function back() {
    setDirection("back");
    setActiveId(null);
  }

  // Chuyển màn: vào chi tiết thì đưa tiêu điểm tới nút "Thông báo" (quay lại), về danh sách thì trả lại đúng vị trí
  // cuộn và dòng vừa đọc (người dùng bàn phím không bị đẩy về đầu)
  React.useLayoutEffect(() => {
    if (activeId) {
      backRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!lastOpened.current) return;
    if (listRef.current) listRef.current.scrollTop = listScroll.current;
    rowRefs.current.get(lastOpened.current)?.focus({ preventScroll: true });
  }, [activeId]);

  const newCount = notices.filter((n) => !seenAtOpen.includes(n.id)).length;
  const slide =
    direction === null
      ? ""
      : cn(
          "fill-mode-both duration-300 motion-safe:animate-in motion-safe:fade-in-0",
          direction === "forward" ? "motion-safe:slide-in-from-right-4" : "motion-safe:slide-in-from-left-4",
        );

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      {/* Vị trí đặt ở khung bọc: StarBorder tự đặt position cho nút */}
      <div
        data-system-inbox=""
        className={cn(
          "fixed right-3 bottom-3 z-30 transition-[bottom,transform] motion-safe:hover:-translate-y-0.5 md:right-4 md:bottom-4",
          className,
        )}
      >
        {/* Vòng sóng lan vài nhịp khi có thông báo chưa xem (tổng dưới 5 giây) */}
        {unread > 0 && !open ? (
          <>
            <span aria-hidden="true" className="inbox-ripple" />
            <span aria-hidden="true" className="inbox-ripple [animation-delay:0.4s]" />
          </>
        ) : null}
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={
              open
                ? "Đóng trung tâm thông báo"
                : unread
                  ? `Mở trung tâm thông báo, ${unread} thông báo mới`
                  : "Mở trung tâm thông báo"
            }
            className={cn(
              "shine group bg-brand-gradient shadow-brand flex size-13 items-center justify-center rounded-full text-white transition-[filter] outline-none hover:brightness-[1.06] focus-visible:ring-[3px] focus-visible:ring-ring/50",
              unread > 0 && !open && "inbox-attention",
            )}
          >
            <Icon
              icon={Notification03Icon}
              size={23}
              className={cn(
                "transition-[scale,rotate,opacity] duration-300 motion-reduce:transition-none",
                open ? "scale-0 rotate-90 opacity-0" : unread > 0 ? "bell-ring" : "group-hover:bell-ring",
              )}
            />
            <Icon
              icon={Cancel01Icon}
              size={22}
              className={cn(
                "absolute transition-[scale,rotate,opacity] duration-300 motion-reduce:transition-none",
                !open && "scale-0 -rotate-90 opacity-0",
              )}
            />
          </button>
        </PopoverTrigger>
        {/* Số đỏ nằm ngoài nút vì nút cắt phần tràn (cho vệt sáng) */}
        {unread ? (
          <span
            aria-hidden="true"
            className="tabular pointer-events-none absolute -top-1 -right-1 flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-bold text-white ring-2 dark:text-neutral-950 ring-background motion-safe:animate-in motion-safe:zoom-in-50"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        ) : null}
      </div>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={12}
        collisionPadding={12}
        aria-label="Trung tâm thông báo"
        // Đang đọc chi tiết thì Esc quay về danh sách trước, bấm lần nữa mới đóng popup
        onEscapeKeyDown={(e) => {
          if (!active) return;
          e.preventDefault();
          back();
        }}
        className="max-h-[min(36rem,var(--radix-popover-content-available-height))] w-[min(25rem,calc(100vw-1.5rem))] gap-0 overflow-hidden rounded-3xl p-0 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] data-open:zoom-in-90 data-[side=top]:slide-in-from-bottom-4 motion-reduce:animate-none"
      >
        {active ? (
          <div key="detail" className={cn("flex min-h-0 flex-1 flex-col", slide)}>
            <div className="flex items-center justify-between gap-2 border-b py-2 pr-2 pl-2">
              <Button
                ref={backRef}
                type="button"
                variant="ghost"
                onClick={back}
                aria-label="Quay lại danh sách thông báo"
                className="gap-1 pr-3 pl-2"
              >
                <Icon icon={ArrowLeft01Icon} /> Thông báo
              </Button>
              <Button type="button" variant="ghost" size="icon" aria-label="Đóng" onClick={() => setOpen(false)}>
                <Icon icon={Cancel01Icon} />
              </Button>
            </div>
            {/* Đọc tên thông báo đang mở khi focus nhảy vào nút quay lại */}
            <p className="sr-only" aria-live="polite">
              Đang xem: {active.title}
            </p>
            <div
              role="region"
              aria-label="Nội dung thông báo"
              tabIndex={0}
              className="min-h-0 flex-1 overflow-y-auto px-5 py-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <NoticeDetailView notice={active} />
            </div>
          </div>
        ) : (
          <div key="list" className={cn("flex min-h-0 flex-1 flex-col", slide)}>
            <div className="flex items-center justify-between gap-2 border-b py-2.5 pr-2 pl-4">
              <p className="flex items-center gap-2 text-base font-semibold">
                Thông báo
                {newCount > 0 ? (
                  <span className="rounded-4xl bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                    {newCount} mới
                  </span>
                ) : null}
              </p>
              <Button type="button" variant="ghost" size="icon" aria-label="Đóng" onClick={() => setOpen(false)}>
                <Icon icon={Cancel01Icon} />
              </Button>
            </div>
            <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto">
              {notices.length ? (
                <ul className="flex flex-col divide-y">
                  {notices.map((n) => (
                    <li key={n.id}>
                      <NoticeRow
                        notice={n}
                        isNew={!seenAtOpen.includes(n.id)}
                        onOpen={() => openNotice(n.id)}
                        buttonRef={(el) => {
                          rowRefs.current.set(n.id, el);
                        }}
                      />
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
                  <span className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                    <Icon icon={Notification03Icon} size={24} />
                  </span>
                  <p className="mt-1 font-medium">Chưa có thông báo nào</p>
                  <p className="text-xs text-muted-foreground">Khi hệ thống có thay đổi, thông báo sẽ hiện ở đây.</p>
                </div>
              )}
            </div>
          </div>
        )}
        <div className="flex flex-col gap-2 border-t bg-muted/40 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Icon icon={CustomerSupportIcon} size={16} className="text-primary" /> Liên hệ hỗ trợ
          </p>
          <div className="grid grid-cols-2 gap-2">
            {contacts.zaloHref ? (
              <Button asChild variant="brand">
                <a href={contacts.zaloHref} target="_blank" rel="noopener noreferrer">
                  Chat Zalo
                </a>
              </Button>
            ) : (
              <Button type="button" variant="outline" className="bg-card text-xs" disabled>
                Zalo: đang cập nhật
              </Button>
            )}
            {contacts.hotlineHref ? (
              <Button asChild variant="outline" className="bg-card">
                <a href={contacts.hotlineHref}>
                  <Icon icon={Call02Icon} /> {contacts.hotline}
                </a>
              </Button>
            ) : (
              <Button type="button" variant="outline" className="bg-card text-xs" disabled>
                Hotline: đang cập nhật
              </Button>
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
