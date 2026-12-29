import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ListViewIcon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { auditActionLabel } from "@/lib/audit-labels";
import { decryptOptional } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { EmptyState, PageHeader } from "@/components/page";
import { formatDateTime, vnDayEnd, vnDayStart } from "@/lib/format";
import { Pagination, parsePage, ToneBadge } from "../_components/ui";
import { AuditFilters } from "./audit-filters";

export const metadata = { title: "Nhật ký kiểm toán" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireAdmin("audit.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const where: Prisma.AuditLogWhereInput = {};
  if (sp.action) where.action = { startsWith: sp.action };
  if (sp.actor === "system") where.actorId = null;
  else if (sp.actor) where.actorId = sp.actor;
  if (sp.target) where.targetId = sp.target;
  // Ngày sai định dạng (sửa tay trên URL) → bỏ qua thay vì lỗi truy vấn
  const from = sp.from ? vnDayStart(sp.from) : null;
  const to = sp.to ? vnDayEnd(sp.to) : null;
  if (from || to) where.createdAt = { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) };

  const [total, logs, actions, admins] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { actor: { select: { nameEnc: true, emailEnc: true, admin: { select: { role: true } } } } },
    }),
    db.auditLog.groupBy({ by: ["action"], _count: { _all: true }, orderBy: { action: "asc" } }),
    db.adminMember.findMany({ include: { user: { select: { id: true, nameEnc: true, emailEnc: true } } } }),
  ]);
  const prefixes = Array.from(new Set(actions.map((a) => a.action.split(".")[0]))).sort();

  return (
    <>
      <PageHeader
        title="Nhật ký kiểm toán"
        description="Mọi thao tác quản trị và sự kiện dữ liệu quan trọng. Nhật ký không chứa dữ liệu cá nhân dạng rõ."
      />
      <AuditFilters
        params={sp}
        actions={[
          ...prefixes.map((p) => ({ id: p, name: `${p}.*` })),
          ...actions.map((a) => {
            const label = auditActionLabel(a.action);
            return { id: a.action, name: `${label ? `${label} · ` : ""}${a.action} (${a._count._all})` };
          }),
        ]}
        actors={[
          { id: "system", name: "Hệ thống / ứng viên tự thực hiện" },
          ...admins.map((a) => ({
            id: a.user.id,
            name: decryptOptional(a.user.nameEnc) ?? decryptOptional(a.user.emailEnc) ?? a.user.id,
          })),
        ]}
      />
      <section className="overflow-hidden rounded-2xl border bg-card">
        {logs.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-3 py-3">Người thực hiện</th>
                  <th className="px-3 py-3">Hành động</th>
                  <th className="px-3 py-3">Đối tượng</th>
                  <th className="px-3 py-3">Chi tiết</th>
                  <th className="px-5 py-3">IP</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id} className="border-b align-top last:border-0">
                    <td className="px-5 py-2.5 font-mono text-xs whitespace-nowrap">{formatDateTime(l.createdAt)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      {l.actor ? (
                        <span className="flex items-center gap-1.5">
                          {decryptOptional(l.actor.nameEnc) ?? decryptOptional(l.actor.emailEnc)}
                          {l.actor.admin ? <ToneBadge tone="info">Admin</ToneBadge> : null}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">{l.actorLabel ?? "hệ thống"}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Link
                        prefetch={false}
                        href={`/admin/nhat-ky?action=${encodeURIComponent(l.action)}`}
                        className="flex flex-col hover:text-primary"
                      >
                        {auditActionLabel(l.action) ? <span>{auditActionLabel(l.action)}</span> : null}
                        <span className="font-mono text-[11px] text-muted-foreground">{l.action}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      {l.targetType ? (
                        l.targetType === "user" && l.targetId ? (
                          <Link
                            prefetch={false}
                            href={`/admin/nguoi-dung/${l.targetId}`}
                            className="font-mono hover:text-primary"
                          >
                            user · {l.targetId.slice(-8)}
                          </Link>
                        ) : (
                          <span className="font-mono">
                            {l.targetType}
                            {l.targetId ? ` · ${l.targetId.slice(-10)}` : ""}
                          </span>
                        )
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="max-w-80 px-3 py-2.5">
                      {l.meta ? (
                        <code
                          className="block truncate font-mono text-[11px] text-muted-foreground"
                          title={JSON.stringify(l.meta)}
                        >
                          {JSON.stringify(l.meta)}
                        </code>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-5 py-2.5 font-mono text-xs text-muted-foreground">{l.ip ?? "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState icon={ListViewIcon} title="Không có nhật ký khớp bộ lọc" />
        )}
      </section>
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/nhat-ky" params={sp} />
    </>
  );
}
