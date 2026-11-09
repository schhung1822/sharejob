import Link from "next/link";
import { Activity03Icon, Key01Icon, Settings02Icon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { LOG_PAGE_SIZE, listLogs } from "@/server/mcp/admin-queries";
import { EmptyState, PageHeader, Panel } from "@/components/page";
import { MoreMenu } from "@/components/dialogs";
import { Button } from "@/components/ui/button";
import { TrendChart } from "../../_components/trend-chart";
import { Pagination, parsePage } from "../../_components/ui";
import { LogTable } from "../_components/shared";
import { LogFilters } from "./log-filters";

export const metadata = { title: "Nhật ký MCP" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | undefined>;
const ID_RE = /^c[a-z0-9]{20,}$/;
const clip = (v: string | undefined, n = 120) => v?.trim().slice(0, n) || undefined;

export default async function McpLogsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const viewer = await requireAdmin("mcp.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const keyId = sp.key && ID_RE.test(sp.key) ? sp.key : undefined;
  const userId = sp.user && ID_RE.test(sp.user) ? sp.user : undefined;

  const [data, keyRef] = await Promise.all([
    listLogs(
      {
        q: clip(sp.q),
        key: keyId,
        user: userId,
        tool: clip(sp.tool, 60),
        status: clip(sp.status, 20),
        client: clip(sp.client),
        method: clip(sp.method, 60),
        from: clip(sp.from, 10),
        to: clip(sp.to, 10),
        page,
      },
      { showPii: can(viewer.admin.role, "candidates.viewPii") },
    ),
    keyId ? db.mcpKey.findUnique({ where: { id: keyId }, select: { prefix: true } }) : Promise.resolve(null),
  ]);
  const filtered = ["q", "key", "user", "tool", "status", "client", "method", "from", "to"].some((k) => sp[k]);

  return (
    <>
      <PageHeader
        title="Nhật ký MCP"
        description="Mọi lượt gọi MCP: công cụ, ứng dụng AI, kết quả và độ trễ. Không lưu nội dung người dùng gửi."
        more={
          <MoreMenu
            items={[
              { label: "Xem khoá MCP", icon: Key01Icon, href: "/admin/mcp" },
              ...(can(viewer.admin.role, "mcp.manage")
                ? [{ label: "Mở cài đặt MCP", icon: Settings02Icon, href: "/admin/mcp/cai-dat" }]
                : []),
            ]}
          />
        }
      />
      <LogFilters
        params={sp}
        total={data.total}
        clients={data.clients}
        methods={data.methods}
        keyPrefix={keyRef?.prefix ?? null}
      />
      <Panel title="Lượt gọi · 30 ngày" description="Theo bộ lọc hiện tại (không tính khoảng ngày), giờ Việt Nam.">
        <TrendChart series={[{ name: "Lượt gọi" }, { name: "Lỗi / bị chặn" }]} points={data.series} />
      </Panel>
      <Panel title="Chi tiết lượt gọi" bodyClassName="p-0 md:p-0">
        {data.rows.length ? (
          <div className="pt-1">
            <LogTable rows={data.rows} />
          </div>
        ) : (
          <EmptyState
            icon={Activity03Icon}
            title={filtered ? "Không có lượt gọi khớp bộ lọc" : "Chưa có lượt gọi nào"}
            description={
              filtered
                ? "Bạn thử bỏ bớt điều kiện hoặc mở rộng khoảng ngày."
                : "Lượt gọi xuất hiện khi ứng viên kết nối ứng dụng AI bằng khoá MCP."
            }
            action={
              filtered ? (
                <Button asChild variant="outline" size="lg">
                  <Link href="/admin/mcp/nhat-ky">Xoá bộ lọc</Link>
                </Button>
              ) : undefined
            }
          />
        )}
      </Panel>
      {data.total > 0 ? (
        <Pagination page={page} pageSize={LOG_PAGE_SIZE} total={data.total} basePath="/admin/mcp/nhat-ky" params={sp} />
      ) : null}
    </>
  );
}
