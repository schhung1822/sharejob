import Link from "next/link";
import type { CvStatus, Prisma } from "@prisma/client";
import { Files01Icon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { decryptOptional, maskEmail } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { EmptyState, KpiCard, KpiGrid, PageHeader } from "@/components/page";
import { formatDateTime, formatNumber, formatPercent } from "@/lib/format";
import { CV_STATUS_LABELS } from "@/server/admin/constants";
import { SENIORITY_LABELS, type JdAnalysis } from "@/server/ai/schemas";
import { Pagination, parsePage, ToneBadge } from "../_components/ui";
import { CvFilters, CvRowActions } from "./cv-client";

export const metadata = { title: "CV & JD" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;
const STATUSES = Object.keys(CV_STATUS_LABELS) as CvStatus[];

export default async function AdminCvPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireAdmin("cv.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const where: Prisma.CvDocumentWhereInput = {};
  if (sp.status && STATUSES.includes(sp.status as CvStatus)) where.status = sp.status as CvStatus;
  if (sp.template) where.templateId = sp.template;
  if (sp.q) where.title = { contains: sp.q, mode: "insensitive" };
  const showPii = can(viewer.admin.role, "candidates.viewPii");

  const [total, cvs, templates, ready, failed, all] = await Promise.all([
    db.cvDocument.count({ where }),
    db.cvDocument.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        template: { select: { name: true } },
        jd: { select: { title: true, redactions: true, source: true } },
        user: { select: { id: true, emailEnc: true, profile: { select: { fullNameEnc: true } } } },
      },
    }),
    db.cvTemplate.findMany({ orderBy: { order: "asc" }, select: { id: true, name: true } }),
    db.cvDocument.count({ where: { status: "READY" } }),
    db.cvDocument.count({ where: { status: "FAILED" } }),
    db.cvDocument.count(),
  ]);
  const avg = await db.cvDocument.aggregate({ _avg: { matchScore: true }, where: { matchScore: { not: null } } });

  return (
    <>
      <PageHeader title="CV & JD" description="Mọi CV ứng viên đã tạo, kèm phân tích JD và trạng thái xử lý." />
      <KpiGrid>
        <KpiCard label="Tổng CV" value={formatNumber(all)} />
        <KpiCard
          label="Hoàn tất"
          value={formatNumber(ready)}
          hint={all ? `${formatPercent(ready / all)} tổng số` : undefined}
          tone="success"
        />
        <KpiCard
          label="Lỗi"
          value={formatNumber(failed)}
          tone={failed ? "danger" : "default"}
          hint={failed ? "Xem nhật ký AI để tìm nguyên nhân" : "Không có lỗi"}
        />
        <KpiCard
          label="Độ khớp trung bình"
          value={avg._avg.matchScore !== null ? `${Math.round(avg._avg.matchScore)}%` : "-"}
          hint="Theo tiêu chí JD"
        />
      </KpiGrid>
      <CvFilters
        params={sp}
        templates={templates}
        statuses={STATUSES.map((s) => ({ id: s, name: CV_STATUS_LABELS[s] }))}
      />
      <section className="overflow-hidden rounded-2xl border bg-card">
        {cvs.length ? (
          <ul className="divide-y">
            {cvs.map((c) => {
              const a = c.analysis as JdAnalysis | null;
              const name = decryptOptional(c.user.profile?.fullNameEnc);
              const email = decryptOptional(c.user.emailEnc) ?? "";
              return (
                <li key={c.id} className="flex flex-col gap-3 px-5 py-4 md:flex-row md:items-start">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{c.title}</span>
                      <ToneBadge tone={c.status === "READY" ? "success" : c.status === "FAILED" ? "danger" : "warning"}>
                        {CV_STATUS_LABELS[c.status]}
                      </ToneBadge>
                      {c.matchScore !== null ? <ToneBadge tone="brand">Khớp {c.matchScore}%</ToneBadge> : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <Link prefetch={false} href={`/admin/nguoi-dung/${c.user.id}`} className="hover:text-primary">
                        {showPii ? (name ?? email) : maskEmail(email)}
                      </Link>{" "}
                      · {c.template?.name ?? "Chưa chọn mẫu"} · {formatDateTime(c.createdAt)} · JD{" "}
                      {c.jd.source === "file" ? "từ file" : c.jd.source === "image" ? "từ ảnh" : "dán"}
                      {c.jd.redactions ? ` · đã che ${c.jd.redactions} thông tin liên hệ` : ""}
                    </p>
                    {a ? (
                      <details className="group text-sm">
                        <summary className="cursor-pointer text-xs font-semibold text-primary">
                          Phân tích JD: {a.jobTitle} · {SENIORITY_LABELS[a.seniority] ?? a.seniority} ·{" "}
                          {a.criteria.length} tiêu chí
                        </summary>
                        <div className="mt-2 flex flex-col gap-2 rounded-xl bg-muted/50 p-3">
                          <ul className="flex flex-col gap-1">
                            {a.criteria.map((cr) => (
                              <li key={cr.id} className="flex justify-between gap-3 text-xs">
                                <span>
                                  {cr.label}
                                  {cr.mustHave ? (
                                    <span className="ml-1 font-semibold text-warning-foreground">· bắt buộc</span>
                                  ) : null}
                                </span>
                                <span className="font-mono">{Math.round(cr.weight * 100)}%</span>
                              </li>
                            ))}
                          </ul>
                          {a.atsKeywords.length ? (
                            <div className="flex flex-wrap gap-1">
                              {a.atsKeywords.map((k) => (
                                <ToneBadge key={k}>{k}</ToneBadge>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      </details>
                    ) : null}
                    {c.status === "FAILED" && c.error ? (
                      <p className="text-xs text-destructive">Lỗi: {c.error}</p>
                    ) : null}
                  </div>
                  {can(viewer.admin.role, "candidates.delete") ? <CvRowActions id={c.id} title={c.title} /> : null}
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyState icon={Files01Icon} title="Chưa có CV nào" description="CV ứng viên tạo sẽ hiển thị ở đây." />
        )}
      </section>
      <Pagination page={page} pageSize={PAGE_SIZE} total={total} basePath="/admin/cv" params={sp} />
    </>
  );
}
