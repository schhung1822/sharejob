import Link from "next/link";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatDate, formatNumber } from "@/lib/format";
import { redactText } from "@/lib/redact";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { listOverduePostings } from "@/server/jobapply/overdue";
import { ToneBadge } from "../../_components/ui";

export const metadata = { title: "Hồ sơ chờ quá lâu" };
export const dynamic = "force-dynamic";

/** Danh sách doanh nghiệp cần nhắc vì để hồ sơ chờ quá lâu. Chỉ có số hồ sơ, không có tên hay CV ứng viên. */
export default async function OverduePage() {
  const admin = await requireAdmin("jobs.view");
  const { hours, rows } = await listOverduePostings();
  const seesPii = can(admin.admin.role, "candidates.viewPii");
  return (
    <>
      <PageHeader
        title="Hồ sơ chờ quá lâu"
        description={
          hours
            ? `Doanh nghiệp chưa trả lời sau ${formatNumber(hours)} giờ. Nhắc họ qua email tài khoản hoặc số điện thoại công khai của doanh nghiệp.`
            : "Đang tắt. Cần bật số giờ ở Cài đặt › Tin tuyển dụng và công bố Chính sách bảo mật từ bản 2.7.0."
        }
      />
      {rows.length ? (
        <p role="note" className="rounded-2xl border bg-card px-4 py-3 text-sm">
          Người liên hệ khai trong hồ sơ xác minh chỉ đồng ý cho việc xác minh. Đừng dùng số hay email đó để nhắc hồ sơ.
        </p>
      ) : null}
      {rows.length ? (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {rows.map((r) => {
            const title = seesPii ? r.title : redactText(r.title);
            return (
              <li key={r.postingId} className="flex flex-wrap items-center gap-3 p-4">
                <div className="flex min-w-0 flex-1 basis-64 flex-col gap-1">
                  <h2 className="font-semibold break-words">{title}</h2>
                  <p className="text-sm text-muted-foreground wrap-anywhere">
                    {r.company} · chờ lâu nhất từ {formatDate(r.oldest)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ToneBadge tone="warning">{formatNumber(r.count)} hồ sơ chờ</ToneBadge>
                  {r.referred ? <ToneBadge tone="info">{formatNumber(r.referred)} qua cộng tác viên</ToneBadge> : null}
                  <Button asChild variant="outline" size="lg">
                    <Link
                      href={`/admin/doanh-nghiep?mo=${r.employerId}`}
                      prefetch={false}
                      aria-label={`Xem doanh nghiệp ${r.company}`}
                    >
                      Xem doanh nghiệp
                    </Link>
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="rounded-2xl border bg-card">
          <EmptyState
            icon={CheckmarkCircle02Icon}
            title={hours ? "Không có doanh nghiệp nào cần nhắc" : "Chưa bật theo dõi"}
            description={
              hours ? "Hồ sơ trong 30 ngày qua đã được trả lời hoặc còn trong hạn." : "Khi bật, danh sách hiện ở đây."
            }
            action={
              <Button asChild variant="outline" size="lg">
                <Link href="/admin/tin-tuyen-dung">Về tin tuyển dụng</Link>
              </Button>
            }
          />
        </section>
      )}
    </>
  );
}
