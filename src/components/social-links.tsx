import {
  Facebook01Icon,
  Linkedin01Icon,
  ThreadsIcon,
  TiktokIcon,
  YoutubeIcon,
} from "@hugeicons/core-free-icons";
import { Icon, type IconType } from "@/components/icon";
import type { SocialLink } from "@/lib/support-links";
import { cn } from "@/lib/utils";

// Hugeicons không có biểu tượng Zalo: hiện chữ "Zalo" trong ô tròn
const ICONS: Partial<Record<SocialLink["id"], IconType>> = {
  facebook: Facebook01Icon,
  youtube: YoutubeIcon,
  tiktok: TiktokIcon,
  threads: ThreadsIcon,
  linkedin: Linkedin01Icon,
};

const TILE = "flex size-10 items-center justify-center rounded-full border border-white/15 text-white";

/** Dãy icon mạng xã hội trên nền tối của chân trang. Kênh chưa có đường dẫn vẫn hiện icon nhưng không bấm được. */
export function SocialLinks({ links, siteName }: { links: SocialLink[]; siteName: string }) {
  return (
    <ul aria-label={`Mạng xã hội của ${siteName}`} className="flex flex-wrap gap-2">
      {links.map((l) => {
        const icon = ICONS[l.id];
        const mark = icon ? <Icon icon={icon} size={20} /> : <span className="text-[11px] font-bold">Zalo</span>;
        return (
          <li key={l.id}>
            {l.href ? (
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${l.label} của ${siteName} (mở tab mới)`}
                className={cn(
                  TILE,
                  "outline-none transition-colors hover:border-white/50 hover:bg-white/10 focus-visible:ring-[3px] focus-visible:ring-white/60",
                )}
              >
                {mark}
              </a>
            ) : (
              <span role="img" aria-label={`${l.label}: đang cập nhật`} title="Đang cập nhật" className={TILE}>
                {mark}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
