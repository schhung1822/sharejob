import { Briefcase01Icon } from "@hugeicons/core-free-icons";
import { EmptyState, Panel } from "@/components/page";
import { formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import type { JobInterestSummary } from "@/server/candidates/interest";
import { InfoRow, ToneBadge } from "../../_components/ui";
import { InterestClear } from "./interest-clear";

/**
 * Khối "Nhu cầu tìm việc (từ Kết nối AI)" ở chi tiết ứng viên. Chỉ thực thể danh mục (ngành, vị trí, công ty,
 * khu vực, cấp bậc) ứng viên đã tra cứu qua MCP - tách khỏi hồ sơ CV, không chứa câu chữ ứng viên gửi.
 */
export function InterestPanel({
  userId,
  data,
  canEdit,
}: {
  userId: string;
  data: JobInterestSummary;
  canEdit: boolean;
}) {
  return (
    <Panel
      title="Nhu cầu tìm việc (từ Kết nối AI)"
      description="Ngành, vị trí, công ty, khu vực, cấp bậc ứng viên đã tra cứu qua Kết nối AI. Tách khỏi hồ sơ CV."
      actions={canEdit && (data.total > 0 || data.jobSeekingAt) ? <InterestClear userId={userId} /> : null}
    >
      <dl className="divide-y">
        <InfoRow label="Trạng thái">
          <span className="flex flex-wrap items-center gap-2">
            {data.seeking ? (
              <ToneBadge tone="success">Đang tìm việc</ToneBadge>
            ) : (
              <ToneBadge>{data.jobSeekingAt ? "Không hoạt động gần đây" : "Chưa ghi nhận"}</ToneBadge>
            )}
            <span className="text-xs text-muted-foreground">
              Đang tìm việc = tra cứu trong {formatNumber(data.days)} ngày gần nhất
            </span>
          </span>
        </InfoRow>
        {data.optOutAt ? (
          <InfoRow label="Ghi nhận">
            <span className="flex flex-wrap items-center gap-2">
              <ToneBadge tone="warning">Ứng viên đã ngừng ghi nhận</ToneBadge>
              <span className="text-xs text-muted-foreground">{formatDateTime(data.optOutAt)}</span>
            </span>
          </InfoRow>
        ) : null}
        <InfoRow label="Tra cứu gần nhất">
          {data.jobSeekingAt ? (
            <span title={formatDateTime(data.jobSeekingAt)}>{formatRelative(data.jobSeekingAt)}</span>
          ) : (
            "-"
          )}
        </InfoRow>
      </dl>
      {!data.tracking ? (
        <p className="mt-3 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          Đang tắt ghi nhận nhu cầu tìm việc (Cài đặt MCP). Dữ liệu dưới đây là từ trước khi tắt.
        </p>
      ) : null}
      {data.groups.length ? (
        <div className="mt-5 flex flex-col gap-5 border-t pt-5">
          {data.groups.map((g) => (
            <section key={g.kind} className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{g.label}</h3>
              <ul className="flex flex-col divide-y">
                {g.items.map((it) => (
                  <li
                    key={it.refId}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm first:pt-0 last:pb-0"
                  >
                    <span className="min-w-0 truncate font-medium">{it.label}</span>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span title={`Lần đầu ${formatDateTime(it.firstSeenAt)}`}>
                        gần nhất {formatRelative(it.lastSeenAt)}
                      </span>
                      <ToneBadge tone="brand">
                        <span className="font-mono tabular">{formatNumber(it.count)}</span> lần
                      </ToneBadge>
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      ) : (
        <EmptyState
          icon={Briefcase01Icon}
          title="Chưa ghi nhận nhu cầu nào"
          description="Nhu cầu xuất hiện khi ứng viên tra cứu tiêu chí, bố cục CV, công ty hoặc phân tích JD qua Kết nối AI."
          className="py-8"
        />
      )}
    </Panel>
  );
}
