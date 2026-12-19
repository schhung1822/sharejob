"use client";

import { toast } from "sonner";
import { Facebook01Icon, Link01Icon, Linkedin01Icon, TwitterIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";

const shareButton =
  "flex size-10 items-center justify-center rounded-full border bg-card text-muted-foreground outline-none transition-colors hover:border-primary/50 hover:text-primary focus-visible:ring-[3px] focus-visible:ring-ring/50";

/**
 * Chia sẻ tin tuyển dụng, bài cẩm nang. Chỉ là liên kết thường: không nhúng mã của mạng xã hội nên họ không nhận
 * gì cho tới khi người xem bấm. `url` là địa chỉ đầy đủ do máy chủ dựng - link vẫn đúng khi chưa tải JavaScript.
 */
export function ShareButtons({
  url,
  title,
  vertical = false,
  className,
}: {
  url: string;
  /** Câu điền sẵn khi đăng lên Twitter (hai mạng còn lại tự đọc tiêu đề từ trang) */
  title?: string;
  /** Cột nổi bên lề trang */
  vertical?: boolean;
  className?: string;
}) {
  const encoded = encodeURIComponent(url);
  const links = [
    { name: "Facebook", icon: Facebook01Icon, href: `https://www.facebook.com/sharer/sharer.php?u=${encoded}` },
    {
      name: "Twitter",
      icon: TwitterIcon,
      href: `https://twitter.com/intent/tweet?url=${encoded}${title ? `&text=${encodeURIComponent(title)}` : ""}`,
    },
    { name: "LinkedIn", icon: Linkedin01Icon, href: `https://www.linkedin.com/sharing/share-offsite/?url=${encoded}` },
  ];
  return (
    <div
      role="group"
      aria-label="Chia sẻ"
      className={cn(
        "flex items-center gap-2",
        vertical && "w-fit flex-col rounded-full border bg-card p-1.5 shadow-sm",
        className,
      )}
    >
      {links.map((l) => (
        <a
          key={l.name}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Chia sẻ lên ${l.name}`}
          title={`Chia sẻ lên ${l.name}`}
          className={shareButton}
        >
          <Icon icon={l.icon} size={18} />
        </a>
      ))}
      <button
        type="button"
        aria-label="Sao chép liên kết"
        title="Sao chép liên kết"
        className={shareButton}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            toast.success("Đã sao chép liên kết");
          } catch {
            toast.error("Chưa sao chép được. Bạn sao chép từ thanh địa chỉ nhé.");
          }
        }}
      >
        <Icon icon={Link01Icon} size={18} />
      </button>
    </div>
  );
}
