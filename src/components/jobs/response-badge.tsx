import { Clock01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import {
  RESPONSE_WINDOW_DAYS,
  responseBadgeLabel,
  responseRateText,
  responseTotalText,
  type ResponseBadge,
} from "@/lib/hiring";
import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Giữ con số dính với đơn vị ("3 ngày", "20 hồ sơ") để màn hẹp không ngắt giữa chừng */
const glue = (text: string) => text.replace(/(\d) /g, "$1\u00a0");

/**
 * Dòng "Thường phản hồi trong X ngày" của một nhà tuyển dụng (đặc tả F-205). Số liệu tổng hợp 90 ngày đã làm thô, tính từ
 * thời điểm nộp và thời điểm phản hồi hồ sơ trên sharejob.vn. Viết thành chữ đọc được (không giấu trong tooltip) để bàn
 * phím và trình đọc màn hình nhận đủ thông tin.
 *
 * - `market` (danh sách việc của cộng tác viên, cần đăng nhập): nhãn (nếu có) + tỉ lệ và số hồ sơ của CẢ công ty - ghi rõ
 *   "công ty" vì ngay cạnh là số hồ sơ của riêng tin đó. Chưa đủ để nói "thường" thì vẫn ghi tỉ lệ, kể cả khi thấp.
 * - `applied` (việc đã ứng tuyển): chỉ khi có nhãn; một câu có chủ ngữ, kèm kỳ số liệu và lời nhắc đây không phải cam kết.
 */
export function ResponseLine({
  badge,
  className,
  variant = "market",
}: {
  badge: ResponseBadge | null | undefined;
  className?: string;
  variant?: "market" | "applied";
}) {
  if (!badge) return null;
  const label = responseBadgeLabel(badge);
  if (variant === "applied" && !label) return null;
  return (
    <p className={cn("flex items-start gap-1.5 text-sm text-muted-foreground", className)}>
      <Icon icon={Clock01Icon} size={16} className="mt-0.5 shrink-0" />
      {variant === "applied" ? (
        <span className="min-w-0">
          <span className="font-medium text-foreground">
            {glue(`Nhà tuyển dụng này thường phản hồi trong ${formatNumber(badge.days ?? 0)} ngày`)}
          </span>
          {glue(
            ` · số liệu ${RESPONSE_WINDOW_DAYS} ngày qua trên ${responseTotalText(badge)}, không phải cam kết cho hồ sơ của bạn`,
          )}
        </span>
      ) : (
        <span className="min-w-0">
          {label ? <span className="font-medium text-foreground">{glue(label)}</span> : null}
          {label ? " · " : null}
          {glue(
            `${RESPONSE_WINDOW_DAYS} ngày qua công ty phản hồi ${responseRateText(badge)} trong ${responseTotalText(badge)} trên sharejob.vn`,
          )}
        </span>
      )}
    </p>
  );
}
