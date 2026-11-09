import Link from "next/link";
import { Settings02Icon } from "@hugeicons/core-free-icons";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { getSetting } from "@/server/settings";
import {
  KEY_PAGE_SIZE,
  listKeys,
  mcpKpis,
  otpTemplateStatus,
  parseKeySort,
  parseKeyStatus,
} from "@/server/mcp/admin-queries";
import { KpiCard, KpiGrid, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Button } from "@/components/ui/button";
import { formatNumber, formatPercent } from "@/lib/format";
import { parsePage } from "../_components/ui";
import { BarList, Notice, toolTitle } from "./_components/shared";
import { KeysView } from "./keys-view";

export const metadata = { title: "Khoá MCP" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;

export default async function McpKeysPage({ searchParams }: { searchParams: Promise<SP> }) {
  const viewer = await requireAdmin("mcp.view");
  const role = viewer.admin.role;
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const showPii = can(role, "candidates.viewPii");
  const manage = can(role, "mcp.manage");
  const canTemplates = can(role, "messaging.config");

  const [list, kpi, tpl, cfg] = await Promise.all([
    listKeys(
      {
        q: sp.q?.trim().slice(0, 120) || undefined,
        status: parseKeyStatus(sp.status),
        abuse: sp.abuse === "1",
        sort: parseKeySort(sp.sort),
        userId: sp.user && /^c[a-z0-9]{20,}$/.test(sp.user) ? sp.user : undefined,
        page,
      },
      { showPii },
    ),
    mcpKpis(),
    otpTemplateStatus(),
    getSetting("mcp"),
  ]);

  const templateLink = (id: string | null) => (id ? `/admin/mau-tin/${id}` : "/admin/mau-tin");

  return (
    <>
      <PageHeader
        title="Khoá MCP"
        description="Khoá ứng viên dùng để kết nối Claude, ChatGPT, Gemini... với kho tri thức tuyển dụng."
        action={
          manage ? (
            <PrimaryLink href="/admin/mcp/cai-dat" icon={Settings02Icon}>
              Cài đặt MCP
            </PrimaryLink>
          ) : undefined
        }
      />

      {!kpi.enabled ? (
        <Notice
          action={
            manage ? (
              <Button asChild variant="outline" size="lg">
                <Link href="/admin/mcp/cai-dat">Bật MCP</Link>
              </Button>
            ) : undefined
          }
        >
          Kết nối AI (MCP) đang tắt. Ứng viên không thấy trang Kết nối AI và mọi kết nối đều bị từ chối.
        </Notice>
      ) : null}
      {cfg.requirePhoneVerified && !tpl.phone.ready ? (
        <Notice
          action={
            canTemplates ? (
              <Button asChild variant="outline" size="lg">
                <Link href={templateLink(tpl.phone.id)}>Mở Mẫu tin</Link>
              </Button>
            ) : undefined
          }
        >
          {!tpl.phone.exists
            ? "Chưa có mẫu ZNS phone_otp - ứng viên không nhận được mã xác minh số điện thoại."
            : !tpl.phone.hasZaloTemplate
              ? "Mẫu ZNS phone_otp chưa chọn template Zalo - ứng viên không nhận được mã xác minh số điện thoại."
              : "Mẫu ZNS phone_otp đang tắt - ứng viên không nhận được mã xác minh số điện thoại."}
        </Notice>
      ) : null}
      {cfg.requireEmailVerified && !tpl.email.ready ? (
        <Notice
          action={
            canTemplates ? (
              <Button asChild variant="outline" size="lg">
                <Link href={templateLink(tpl.email.id)}>Mở Mẫu tin</Link>
              </Button>
            ) : undefined
          }
        >
          {tpl.email.exists
            ? "Mẫu email email_otp đang tắt - ứng viên chưa xác minh email sẽ không nhận được mã."
            : "Chưa có mẫu email email_otp - ứng viên chưa xác minh email sẽ không nhận được mã."}
        </Notice>
      ) : null}
      {kpi.suspicious ? (
        <Notice
          action={
            <Button asChild variant="outline" size="lg">
              <Link href="/admin/mcp?abuse=1">Xem khoá nghi lạm dụng</Link>
            </Button>
          }
        >
          {formatNumber(kpi.suspicious)} khoá được dùng từ hơn {formatNumber(cfg.maxIpsPerDay)} IP khác nhau trong 24
          giờ - có thể đang bị chia sẻ.
        </Notice>
      ) : null}

      <KpiGrid>
        <KpiCard
          label="Khoá đang hoạt động"
          value={formatNumber(kpi.active)}
          hint={kpi.suspended ? `${formatNumber(kpi.suspended)} khoá đang tạm khoá` : "Không có khoá tạm khoá"}
          tone={kpi.suspended ? "warning" : "default"}
        />
        <KpiCard
          label="Đã xác minh email + SĐT"
          value={formatNumber(kpi.verifiedUsers)}
          hint={`${formatNumber(kpi.usersWithKey)} người đang có khoá`}
        />
        <KpiCard
          label="Lượt gọi công cụ hôm nay"
          value={formatNumber(kpi.callsToday)}
          hint={`${formatNumber(kpi.calls7)} lượt trong 7 ngày`}
        />
        <KpiCard
          label="Tỷ lệ lỗi · 7 ngày"
          value={kpi.errorRate7 === null ? "-" : formatPercent(kpi.errorRate7)}
          hint={`${formatNumber(kpi.denied7)} bị từ chối · ${formatNumber(kpi.rateLimited7)} quá hạn mức`}
          tone={kpi.errorRate7 !== null && kpi.errorRate7 > 0.05 ? "danger" : kpi.rateLimited7 ? "warning" : "default"}
        />
      </KpiGrid>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Panel title="Công cụ dùng nhiều · 7 ngày">
          <BarList items={kpi.topTools} labelOf={toolTitle} empty="Chưa có lượt gọi công cụ nào trong 7 ngày." />
        </Panel>
        <Panel title="Ứng dụng AI · 7 ngày" description="Theo tên ứng dụng gửi lên khi kết nối.">
          <BarList items={kpi.topClients} empty="Chưa có ứng dụng nào kết nối trong 7 ngày." />
        </Panel>
      </div>

      <KeysView
        rows={list.rows}
        total={list.total}
        page={page}
        pageSize={KEY_PAGE_SIZE}
        params={sp}
        maxIpsPerDay={list.maxIpsPerDay}
        perms={{ suspend: can(role, "mcp.view"), manage, candidates: can(role, "candidates.view") }}
      />
    </>
  );
}
