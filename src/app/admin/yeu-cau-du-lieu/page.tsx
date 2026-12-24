import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { ShieldUserIcon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { decryptOptional, maskEmail } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { EmptyState, KpiCard, KpiGrid, PageHeader } from "@/components/page";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { DSR_DAYS, DSR_LABELS, DSR_STATUS_LABELS, OPEN_DSR, effectiveDue } from "@/server/privacy/dsr";
import { Pagination, parsePage, ToneBadge, type Tone } from "../_components/ui";
import { DsrActions } from "./dsr-actions";

export const metadata = { title: "Yêu cầu dữ liệu" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const DAY = 86_400_000;

function countdown(due: Date, now: Date): { text: string; tone: Tone } {
  const diff = due.getTime() - now.getTime();
  const days = Math.ceil(Math.abs(diff) / DAY);
  if (diff < 0) return { text: `Quá hạn ${days} ngày`, tone: "danger" };
  if (diff < 3 * DAY) return { text: `Còn ${Math.max(1, days)} ngày`, tone: "warning" };
  return { text: `Còn ${days} ngày`, tone: "neutral" };
}

export default async function DsrPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const viewer = await requireAdmin("dsr.manage");
  const sp = await searchParams;
  const view = sp.view === "closed" || sp.view === "all" ? sp.view : "open";
  const page = parsePage(sp.page);
  const where: Prisma.DataSubjectRequestWhereInput = sp.id
    ? { id: sp.id }
    : view === "open"
      ? { status: { in: OPEN_DSR } }
      : view === "closed"
        ? { status: { in: ["COMPLETED", "REJECTED"] } }
        : {};
  const now = new Date();
  const showPii = can(viewer.admin.role, "candidates.viewPii");

  const [total, rows, open] = await Promise.all([
    db.dataSubjectRequest.count({ where }),
    db.dataSubjectRequest.findMany({
      where,
      orderBy: view === "open" ? [{ dueAt: "asc" }] : [{ receivedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        user: { select: { id: true, emailEnc: true, profile: { select: { fullNameEnc: true } } } },
        handler: { select: { nameEnc: true } },
      },
    }),
    db.dataSubjectRequest.findMany({
      where: { status: { in: OPEN_DSR } },
      select: { dueAt: true, extendedDueAt: true, acknowledgedAt: true, acknowledgeDue: true },
    }),
  ]);
  const overdue = open.filter((r) => effectiveDue(r) < now).length;
  const ackLate = open.filter((r) => !r.acknowledgedAt && r.acknowledgeDue < now).length;
  const dueSoon = open.filter(
    (r) => effectiveDue(r) >= now && effectiveDue(r).getTime() - now.getTime() < 3 * DAY,
  ).length;

  return (
    <>
      <PageHeader
        title="Yêu cầu dữ liệu"
        description="Yêu cầu của chủ thể dữ liệu theo NĐ 356/2025: phản hồi trong 2 ngày làm việc, xử lý đúng hạn từng loại."
      />
      <KpiGrid>
        <KpiCard label="Đang mở" value={formatNumber(open.length)} />
        <KpiCard
          label="Chưa phản hồi đúng hạn"
          value={formatNumber(ackLate)}
          tone={ackLate ? "danger" : "default"}
          hint="Hạn 2 ngày làm việc"
        />
        <KpiCard label="Đến hạn trong 3 ngày" value={formatNumber(dueSoon)} tone={dueSoon ? "warning" : "default"} />
        <KpiCard
          label="Quá hạn"
          value={formatNumber(overdue)}
          tone={overdue ? "danger" : "success"}
          hint={overdue ? "Cần xử lý ngay" : "Không có"}
        />
      </KpiGrid>
      <nav aria-label="Lọc yêu cầu" className="flex w-fit gap-1 rounded-4xl bg-muted p-1">
        {[
          { id: "open", label: "Đang mở" },
          { id: "closed", label: "Đã đóng" },
          { id: "all", label: "Tất cả" },
        ].map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={`/admin/yeu-cau-du-lieu${t.id === "open" ? "" : `?view=${t.id}`}`}
            className={cn(
              "rounded-4xl px-4 py-1.5 text-sm font-medium text-muted-foreground",
              view === t.id && !sp.id && "bg-background text-foreground shadow-sm",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <section className="rounded-2xl border bg-card">
        {rows.length ? (
          <ul className="divide-y">
            {rows.map((r) => {
              const isOpen = OPEN_DSR.includes(r.status);
              const due = effectiveDue(r);
              const cd = countdown(due, now);
              const ackCd = !r.acknowledgedAt && isOpen ? countdown(r.acknowledgeDue, now) : null;
              const email = decryptOptional(r.user?.emailEnc) ?? "";
              const name = decryptOptional(r.user?.profile?.fullNameEnc);
              return (
                <li key={r.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-start">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{DSR_LABELS[r.type]}</span>
                      <ToneBadge
                        tone={r.status === "COMPLETED" ? "success" : r.status === "REJECTED" ? "neutral" : "warning"}
                      >
                        {DSR_STATUS_LABELS[r.status]}
                      </ToneBadge>
                      {isOpen ? <ToneBadge tone={cd.tone}>Hạn xử lý: {cd.text}</ToneBadge> : null}
                      {ackCd ? (
                        <ToneBadge tone={ackCd.tone === "danger" ? "danger" : "warning"}>
                          Phản hồi: {ackCd.text}
                        </ToneBadge>
                      ) : null}
                      <span className="font-mono text-xs text-muted-foreground">#{r.id.slice(-8).toUpperCase()}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {r.user ? (
                        <Link prefetch={false} href={`/admin/nguoi-dung/${r.user.id}`} className="text-primary">
                          {showPii ? (name ?? email) : maskEmail(email)}
                        </Link>
                      ) : (
                        <span className="font-mono">{r.subjectRef} (tài khoản đã xoá)</span>
                      )}{" "}
                      · nhận {formatDateTime(r.receivedAt)} · hạn {formatDate(due)}
                      {r.extendedDueAt ? " (đã gia hạn)" : ` (${DSR_DAYS[r.type]} ngày)`}
                      {r.completedAt ? ` · đóng ${formatDate(r.completedAt)}` : ""}
                      {r.handler ? ` · xử lý: ${decryptOptional(r.handler.nameEnc) ?? "quản trị viên"}` : ""}
                    </p>
                    {r.details ? (
                      <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm whitespace-pre-line">{r.details}</p>
                    ) : null}
                    {r.resolutionNote ? (
                      <p className="text-sm text-muted-foreground">Ghi chú: {r.resolutionNote}</p>
                    ) : null}
                  </div>
                  {isOpen ? (
                    <DsrActions
                      id={r.id}
                      type={r.type}
                      acknowledged={Boolean(r.acknowledgedAt)}
                      extended={Boolean(r.extendedDueAt)}
                      maxExtend={DSR_DAYS[r.type]}
                      canErase={r.type === "ERASE" && Boolean(r.user) && can(viewer.admin.role, "candidates.delete")}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState
            icon={ShieldUserIcon}
            title={view === "open" ? "Không có yêu cầu đang mở" : "Chưa có yêu cầu"}
            description="Yêu cầu ứng viên gửi từ trang Quyền dữ liệu sẽ xuất hiện ở đây."
          />
        )}
      </section>
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/yeu-cau-du-lieu" params={sp} />
    </>
  );
}
