"use client";

import { Bookmark01Icon, BookmarkCheck01Icon } from "@hugeicons/core-free-icons";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/icon";
import { Button } from "@/components/ui/button";
import { SAVED_TOAST, isSavableJobId } from "@/lib/saved-jobs";
import { resumeHref } from "@/lib/resume-path";
import { cn } from "@/lib/utils";
import { setSavedJobAction } from "@/server/savedjob/actions";

type Ctx = {
  signedIn: boolean;
  has: (id: string) => boolean;
  toggle: (id: string) => Promise<void>;
  busy: (id: string) => boolean;
};

const SavedJobsContext = createContext<Ctx | null>(null);

/**
 * Cấp trạng thái "đã lưu" cho mọi nút Lưu bên dưới. Máy chủ chỉ truyền mã các tin của chính người đang xem.
 * Không bọc provider (chế độ xem giao diện chưa có cơ sở dữ liệu, hoặc vai trò không phải ứng viên) thì nút không hiện.
 */
export function SavedJobsProvider({
  initialIds,
  signedIn,
  children,
}: {
  initialIds: string[];
  signedIn: boolean;
  children: React.ReactNode;
}) {
  const [ids, setIds] = useState<Set<string>>(() => new Set(initialIds));
  const [pending, setPending] = useState<Set<string>>(() => new Set());
  // Bản sao đồng bộ của `ids`: quyết định "lưu hay bỏ lưu" phải đọc được ngay, không chờ React chạy hàm cập nhật state
  const idsRef = useRef<Set<string>>(ids);
  const inFlight = useRef<Set<string>>(new Set());

  const apply = useCallback((id: string, saved: boolean) => {
    const next = new Set(idsRef.current);
    if (saved) next.add(id);
    else next.delete(id);
    idsRef.current = next;
    setIds(next);
  }, []);

  const toggle = useCallback(
    async (id: string) => {
      if (inFlight.current.has(id)) return;
      inFlight.current.add(id);
      setPending((p) => new Set(p).add(id));
      const want = !idsRef.current.has(id);
      // Đổi trạng thái ngay cho người dùng thấy, lỗi thì trả lại
      apply(id, want);
      try {
        const r = await setSavedJobAction({ postingId: id, saved: want });
        if (!r.ok) throw new Error(r.error);
        toast.success(want ? SAVED_TOAST.saved : SAVED_TOAST.unsaved);
      } catch (e) {
        apply(id, !want);
        toast.error(e instanceof Error && e.message ? e.message : "Chưa lưu được. Bạn thử lại nhé.");
      } finally {
        inFlight.current.delete(id);
        setPending((p) => {
          const next = new Set(p);
          next.delete(id);
          return next;
        });
      }
    },
    [apply],
  );

  const value = useMemo<Ctx>(
    () => ({ signedIn, has: (id) => ids.has(id), toggle, busy: (id) => pending.has(id) }),
    [signedIn, ids, toggle, pending],
  );
  return <SavedJobsContext.Provider value={value}>{children}</SavedJobsContext.Provider>;
}

/**
 * Nút lưu việc. `icon` = nút tròn nhỏ trên thẻ việc; `full` = nút có chữ ở trang chi tiết.
 * Khách chưa đăng nhập bấm thì được dẫn tới đăng nhập rồi quay lại đúng tin này (`slug`).
 */
export function SaveJobButton({
  jobId,
  slug,
  title,
  variant = "icon",
  className,
}: {
  jobId: string;
  slug: string;
  title: string;
  variant?: "icon" | "full";
  className?: string;
}) {
  const ctx = useContext(SavedJobsContext);
  if (!ctx || !isSavableJobId(jobId)) return null;
  const isIcon = variant === "icon";
  const saved = ctx.signedIn && ctx.has(jobId);
  const icon = <Icon icon={saved ? BookmarkCheck01Icon : Bookmark01Icon} size={isIcon ? 18 : 16} />;
  // Vùng chạm tối thiểu 40px trên điện thoại (nút nằm sát link phủ cả thẻ nên bấm trượt sẽ mở trang chi tiết)
  const sizing = isIcon ? "relative z-10 max-md:size-10" : "h-11 px-5 text-base";

  if (!ctx.signedIn) {
    return (
      <Button
        asChild
        variant={isIcon ? "ghost" : "outline"}
        size={isIcon ? "icon-sm" : "lg"}
        className={cn(sizing, className)}
      >
        <a
          href={resumeHref(`/viec-lam/${slug}`)}
          aria-label={isIcon ? `Đăng nhập để lưu việc: ${title}` : undefined}
          title="Đăng nhập để lưu việc"
        >
          {icon}
          {isIcon ? null : "Lưu việc"}
        </a>
      </Button>
    );
  }
  const busy = ctx.busy(jobId);
  return (
    <Button
      type="button"
      variant={isIcon ? "ghost" : "outline"}
      size={isIcon ? "icon-sm" : "lg"}
      // aria-disabled (không dùng disabled) để nút không mất focus bàn phím khi đang xử lý
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      // Nút icon: nhãn cố định + aria-pressed. Nút có chữ: chữ hiện ("Lưu việc" / "Đã lưu") làm tên
      aria-label={isIcon ? `Lưu việc: ${title}` : undefined}
      aria-pressed={isIcon ? saved : undefined}
      title={saved ? "Bỏ lưu việc" : "Lưu việc"}
      onClick={() => {
        if (!busy) void ctx.toggle(jobId);
      }}
      className={cn(sizing, saved && "text-primary", className)}
    >
      {icon}
      {isIcon ? null : saved ? "Đã lưu" : "Lưu việc"}
    </Button>
  );
}
