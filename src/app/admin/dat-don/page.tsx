import Link from "next/link";
import { InboxIcon } from "@hugeicons/core-free-icons";
import { EmptyState, PageHeader } from "@/components/page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { decrypt, decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { db } from "@/lib/db";
import { formatDateTime, formatNumber } from "@/lib/format";
import {
  ORDER_MIN_PRIVACY_VERSION,
  ORDER_PLAN_LABELS,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderPlan,
  type OrderStatus,
} from "@/lib/service-order";
import { cn } from "@/lib/utils";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { getJobCatalog } from "@/server/jobboard";
import { loadOrderGate } from "@/server/orders/gate";
import { getSetting } from "@/server/settings";
import { Pagination, ToneBadge, parsePage } from "../_components/ui";
import { OrderControls } from "./order-controls";

export const metadata = { title: "Đơn đặt tuyển dụng" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 20;
const TONES = { NEW: "warning", CONTACTED: "success", CLOSED: "neutral" } as const;

function readContact(payload: string): { name: string; phone: string; email: string } {
  try {
    return JSON.parse(decrypt(payload)) as { name: string; phone: string; email: string };
  } catch {
    return { name: "Không đọc được", phone: "", email: "" };
  }
}

export default async function ServiceOrdersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const admin = await requireAdmin("jobs.view");
  const sp = await searchParams;
  const status: OrderStatus = (ORDER_STATUSES as readonly string[]).includes(sp.status ?? "")
    ? (sp.status as OrderStatus)
    : "NEW";
  const page = parsePage(sp.page);
  // Tìm theo tên công ty (không tìm theo số điện thoại: không đưa dữ liệu cá nhân lên URL)
  const q = (sp.q ?? "").trim().slice(0, 120);
  const where = { status, ...(q ? { companyName: { contains: q, mode: "insensitive" as const } } : {}) };
  const full = can(admin.admin.role, "candidates.viewPii");
  const manage = can(admin.admin.role, "jobs.moderate");
  const [rows, total, catalog, gate, cfg] = await Promise.all([
    db.serviceOrder.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    db.serviceOrder.count({ where }),
    getJobCatalog(),
    loadOrderGate(),
    getSetting("recruiting"),
  ]);
  const place = (slug: string) => catalog.provinces.find((p) => p.slug === slug)?.name ?? slug;
  return (
    <>
      <PageHeader
        title="Đơn đặt tuyển dụng"
        description={`Đơn khu công nghiệp gửi từ trang Nhà tuyển dụng. Đơn tự xoá sau ${formatNumber(cfg.orderRetentionDays)} ngày.`}
      />
      {gate.open ? null : (
        <p role="note" className="rounded-2xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
          Form đang đóng. Cần bật ở Cài đặt › Tuyển hộ và công bố Chính sách bảo mật từ bản {ORDER_MIN_PRIVACY_VERSION}{" "}
          ở Chính sách.
        </p>
      )}
      <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
        {ORDER_STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/dat-don?status=${s}`}
            aria-current={s === status ? "page" : undefined}
            className={cn(
              "rounded-4xl border px-4 py-2 text-sm font-medium",
              s === status ? "bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
            )}
          >
            {ORDER_STATUS_LABELS[s]}
          </Link>
        ))}
      </nav>
      <form action="/admin/dat-don" className="flex flex-wrap gap-2">
        <input type="hidden" name="status" value={status} />
        <Input
          name="q"
          defaultValue={q}
          placeholder="Tìm theo tên công ty"
          aria-label="Tìm theo tên công ty"
          className="max-w-xs bg-card"
        />
        <Button type="submit" variant="outline">
          Tìm
        </Button>
      </form>
      {!rows.length ? (
        <section className="rounded-2xl border bg-card">
          <EmptyState icon={InboxIcon} title="Không có đơn nào" description="Đơn mới sẽ hiện ở đây." />
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((o) => {
            const contact = readContact(o.contactEnc);
            const detail = decryptOptional(o.detailEnc);
            const plan = ORDER_PLAN_LABELS[o.plan as OrderPlan] ?? o.plan;
            return (
              <li key={o.id} className="flex flex-col gap-3 rounded-2xl border bg-card p-4 md:p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <h2 className="text-base font-semibold break-words">{o.companyName}</h2>
                    <p className="text-sm text-muted-foreground">
                      {plan} · {formatNumber(o.headcount)} người · {place(o.provinceSlug)} · Gửi{" "}
                      {formatDateTime(o.createdAt)}
                    </p>
                  </div>
                  <ToneBadge tone={TONES[o.status]}>{ORDER_STATUS_LABELS[o.status]}</ToneBadge>
                </div>
                <p className="text-sm wrap-anywhere">
                  {full
                    ? [contact.name, contact.phone, contact.email].filter(Boolean).join(" · ")
                    : [maskPhone(contact.phone), contact.email ? maskEmail(contact.email) : ""]
                        .filter(Boolean)
                        .join(" · ")}
                </p>
                {detail && full ? (
                  <p className="text-sm whitespace-pre-line text-muted-foreground wrap-anywhere">{detail}</p>
                ) : null}
                {manage ? <OrderControls id={o.id} status={o.status} company={o.companyName} /> : null}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination
        page={page}
        pageSize={PAGE_SIZE}
        total={total}
        basePath="/admin/dat-don"
        params={{ status, q }}
      />
    </>
  );
}
