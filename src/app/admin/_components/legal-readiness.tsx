import Link from "next/link";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { formatNumber } from "@/lib/format";
import { LEGAL_META } from "@/server/legal";
import type { Readiness } from "@/server/legal/readiness";

/** Lời báo ở "Cần chú ý": tính năng đang bật nhưng bị đóng vì văn bản đang công bố còn cũ. */
export function LegalReadinessNotice({ features, docs }: Readiness) {
  if (!features.length) return null;
  return (
    <div className="flex items-start gap-3 rounded-xl p-2 text-sm">
      <Icon icon={Alert02Icon} size={18} className="mt-0.5 shrink-0 text-destructive" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p>
          <strong>{formatNumber(features.length)} tính năng đang đóng</strong> vì văn bản pháp lý đang công bố còn cũ.
        </p>
        <ul className="flex flex-col gap-0.5 text-muted-foreground">
          {docs.map((d) => (
            <li key={d.type}>
              {LEGAL_META[d.type].title}: {d.have ? <>đang bản {d.have}</> : "chưa công bố"}, cần từ bản {d.need}
            </li>
          ))}
        </ul>
        <details>
          <summary className="cursor-pointer font-medium">Xem tính năng đang đóng</summary>
          <ul className="mt-1 flex list-disc flex-col gap-0.5 pl-5 text-muted-foreground">
            {features.map((f) => (
              <li key={f.label}>{f.label}</li>
            ))}
          </ul>
        </details>
        <p className="text-muted-foreground">
          Rà nội dung rồi công bố ở trang Chính sách. Số phiên bản của bản nháp phải từ mức cần trở lên.
        </p>
        <Link href="/admin/chinh-sach" className="self-start font-semibold text-primary">
          Mở trang Chính sách
        </Link>
      </div>
    </div>
  );
}
