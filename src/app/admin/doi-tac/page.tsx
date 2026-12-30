import Image from "next/image";
import Link from "next/link";
import { ChartLineData01Icon, ViewIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/icon";
import { PageHeader, Panel } from "@/components/page";
import { Button } from "@/components/ui/button";
import { decryptOptional } from "@/lib/crypto";
import { db } from "@/lib/db";
import { formatNumber } from "@/lib/format";
import { PARTNERS } from "@/lib/handbook";
import { PARTNER_REPORT_MIN_PRIVACY_VERSION, partnerHref, partnerReportHref, withPartnerSource } from "@/lib/partners";
import { cn } from "@/lib/utils";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { appBaseUrl } from "@/server/mcp/url";
import { loadPartnerReportGate, partnerStats } from "@/server/partners/report";
import { CopyLine, ReportLink, ReportSettings } from "./partner-actions";

export const metadata = { title: "Đối tác" };
export const dynamic = "force-dynamic";

export default async function AdminPartnersPage() {
  const viewer = await requireAdmin("content.manage");
  const canShare = can(viewer.admin.role, "settings.manage");
  const [keys, gate, base, stats] = await Promise.all([
    canShare ? db.partnerReportKey.findMany({ select: { slug: true, keyEnc: true } }) : [],
    loadPartnerReportGate(),
    appBaseUrl(),
    Promise.all(PARTNERS.map((p) => partnerStats(p.slug))),
  ]);

  return (
    <>
      <PageHeader
        title="Đối tác"
        description="Link gửi cho từng đối tác của dự án, số người đến từ link đó và báo cáo cho họ."
      />

      {canShare ? (
        <Panel
          title="Báo cáo cho đối tác"
          description="Đối tác mở bằng link riêng, không cần đăng nhập, và chỉ thấy số liệu tổng hợp."
        >
          <div className="flex flex-col gap-4">
            {gate.docsReady ? null : (
              <p role="status" className="rounded-xl bg-warning/15 p-3 text-sm">
                Link báo cáo chưa mở: cần công bố Chính sách bảo mật từ bản {PARTNER_REPORT_MIN_PRIVACY_VERSION} (đang
                công bố {gate.privacyVersion ?? "chưa có"}).{" "}
                {can(viewer.admin.role, "legal.manage") ? (
                  <Link href="/admin/chinh-sach" className="font-semibold text-primary">
                    Mở trang Chính sách
                  </Link>
                ) : null}
              </p>
            )}
            <ReportSettings enabled={gate.enabled} minGroup={gate.minGroup} />
          </div>
        </Panel>
      ) : null}

      <ul className="flex flex-col gap-3">
        {PARTNERS.map((p, i) => {
          const s = stats[i]!;
          const token = decryptOptional(keys.find((k) => k.slug === p.slug)?.keyEnc ?? null);
          return (
            <li key={p.slug} className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5">
              <div className="flex flex-wrap items-center gap-4">
                <div
                  className={cn(
                    "flex h-16 w-28 shrink-0 items-center justify-center rounded-xl border p-2",
                    p.dark ? "bg-logo-surface-dark" : "bg-logo-surface",
                  )}
                >
                  <Image src={p.logo} alt="" width={104} height={52} className="max-h-full w-auto object-contain" />
                </div>
                <div className="flex min-w-0 flex-1 basis-48 flex-col gap-1">
                  <h2 className="text-base font-semibold">{p.name}</h2>
                  <p className="text-sm text-muted-foreground">
                    {p.tag} · {formatNumber(s.accounts)} ứng viên đăng ký · {formatNumber(s.applied)} đã nộp hồ sơ
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="outline" size="sm" className="max-md:h-10">
                    <Link href={partnerHref(p.slug)} prefetch={false}>
                      <Icon icon={ViewIcon} /> Xem trang <span className="sr-only">của {p.name}</span>
                    </Link>
                  </Button>
                  <Button asChild variant="outline" size="sm" className="max-md:h-10">
                    <Link href={`/admin/doi-tac/${p.slug}/so-lieu`} prefetch={false}>
                      <Icon icon={ChartLineData01Icon} /> Xem số liệu <span className="sr-only">của {p.name}</span>
                    </Link>
                  </Button>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <CopyLine label="Trang đối tác" of={p.name} value={`${base}${partnerHref(p.slug)}`} />
                <CopyLine
                  label="Link việc làm"
                  of={p.name}
                  value={`${base}${withPartnerSource("/viec-lam", p.slug)}`}
                />
                {canShare ? (
                  <ReportLink slug={p.slug} name={p.name} url={token ? `${base}${partnerReportHref(token)}` : null} />
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
