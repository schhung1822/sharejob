import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { Add01Icon, DatabaseImportIcon, Layers01Icon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { EmptyState, KpiCard, PageHeader, PrimaryLink } from "@/components/page";
import { MoreMenu } from "@/components/dialogs";
import { cn } from "@/lib/utils";
import { formatNumber, formatRelative } from "@/lib/format";
import { CRITERIA_SCOPE_LABELS } from "@/server/knowledge/schema";
import { parsePage, ToneBadge } from "../_components/ui";
import {
  NATIONWIDE_FILTER,
  OTHER_REGION_LABEL,
  REGIONS,
  REGION_LABELS,
  companyFormFromData,
  roleFormFromData,
  type ProvinceOpt,
  type RegionKey,
} from "./_components/values";
import { loadKnowledgeOptions, updaterNames } from "./_lib/queries";
import {
  CompaniesTab,
  CriteriaTab,
  GuidelinesTab,
  KnowledgeListShell,
  KnowledgeToolbar,
  RolesTab,
  type CompanyRow,
  type CriteriaRow,
  type GuidelineRow,
  type KStatus,
  type RoleRow,
} from "./knowledge-client";

export const metadata = { title: "Kho tri thức" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "tong-quan", label: "Tổng quan theo ngành" },
  { id: "vi-tri", label: "Vị trí" },
  { id: "cong-ty", label: "Công ty" },
  { id: "tieu-chi", label: "Tiêu chí" },
  { id: "bo-cuc", label: "Bố cục CV" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const PAGE_SIZE = 20;
const STATUSES: KStatus[] = ["DRAFT", "PUBLISHED", "ARCHIVED"];

const PRIMARY: Record<TabId, { href: string; label: string }> = {
  "tong-quan": { href: "/admin/tri-thuc?tab=vi-tri&moi=1", label: "Thêm vị trí" },
  "vi-tri": { href: "/admin/tri-thuc?tab=vi-tri&moi=1", label: "Thêm vị trí" },
  "cong-ty": { href: "/admin/tri-thuc?tab=cong-ty&moi=1", label: "Thêm công ty" },
  "tieu-chi": { href: "/admin/tri-thuc/tieu-chi/moi", label: "Thêm bộ tiêu chí" },
  "bo-cuc": { href: "/admin/tri-thuc/bo-cuc/moi", label: "Thêm bố cục" },
};

const ci = "insensitive" as const;

export default async function KnowledgePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireAdmin("knowledge.manage");
  const canPublishCompany = can(viewer.admin.role, "knowledge.publishCompany");
  const sp = await searchParams;
  const tab: TabId = TABS.some((t) => t.id === sp.tab) ? (sp.tab as TabId) : "tong-quan";
  const status = STATUSES.includes(sp.status as KStatus) ? (sp.status as KStatus) : undefined;
  const field = sp.field || undefined;
  const q = sp.q?.trim().slice(0, 100) || undefined;
  const page = parsePage(sp.page);
  const region = REGIONS.includes(sp.region as RegionKey) ? (sp.region as RegionKey) : undefined;
  const province = sp.province?.slice(0, 40) || undefined;
  const params = { ...sp, tab };

  const [kpi, options] = await Promise.all([loadKpi(), loadKnowledgeOptions()]);
  const provinceName = new Map(options.provinces.map((p) => [p.id, p.name]));
  const now = new Date();

  let body: React.ReactNode = null;
  if (tab === "tong-quan") {
    body = (
      <>
        {await overview(options.fields)}
        {options.fields.length ? await locationOverview(options.provinces) : null}
      </>
    );
  } else if (tab === "vi-tri") {
    const where: Prisma.JobRoleWhereInput = {
      ...(field ? { fieldId: field } : {}),
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: ci } },
              { slug: { contains: q, mode: ci } },
              { aliases: { has: q } },
              { keywords: { has: q.toLowerCase() } },
            ],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      db.jobRole.count({ where }),
      db.jobRole.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { field: { select: { name: true } }, _count: { select: { criteria: true, guidelines: true } } },
      }),
    ]);
    const names = await updaterNames(rows.map((r) => r.updatedBy));
    const data: RoleRow[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      fieldName: r.field.name,
      levels: r.levels,
      status: r.status,
      criteria: r._count.criteria,
      guidelines: r._count.guidelines,
      updatedLabel: formatRelative(r.updatedAt, now),
      updatedBy: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
      data: roleFormFromData(r),
    }));
    body = (
      <KnowledgeListShell>
        <KnowledgeToolbar
          key={tab}
          params={params}
          fields={options.fields}
          total={total}
          unit="vị trí"
          searchPlaceholder="Tìm theo tên, mã, tên gọi khác"
        />
        <RolesTab rows={data} fields={options.fields} total={total} page={page} pageSize={PAGE_SIZE} params={params} />
      </KnowledgeListShell>
    );
  } else if (tab === "cong-ty") {
    const where: Prisma.CompanyWhereInput = {
      ...(field ? { fieldId: field } : {}),
      ...(status ? { status } : {}),
      ...(province && province !== NATIONWIDE_FILTER
        ? { provinces: { some: { id: province } } }
        : region
          ? { provinces: { some: { region } } }
          : {}),
      ...(q
        ? {
            OR: [{ name: { contains: q, mode: ci } }, { slug: { contains: q, mode: ci } }, { aliases: { has: q } }],
          }
        : {}),
    };
    const [total, rows] = await Promise.all([
      db.company.count({ where }),
      db.company.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          field: { select: { name: true } },
          provinces: { select: { id: true }, orderBy: { order: "asc" } },
          _count: { select: { criteria: true } },
        },
      }),
    ]);
    const names = await updaterNames(rows.map((r) => r.updatedBy));
    const data: CompanyRow[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      fieldName: r.field?.name ?? null,
      size: r.size,
      website: r.website,
      provinceNames: r.provinces.map((p) => provinceName.get(p.id) ?? "-"),
      status: r.status,
      criteria: r._count.criteria,
      updatedLabel: formatRelative(r.updatedAt, now),
      updatedBy: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
      data: companyFormFromData(r),
    }));
    body = (
      <KnowledgeListShell>
        <KnowledgeToolbar
          key={tab}
          params={params}
          fields={options.fields}
          total={total}
          unit="công ty"
          searchPlaceholder="Tìm theo tên, mã, tên gọi khác"
          provinces={options.provinces}
        />
        <CompaniesTab
          rows={data}
          fields={options.fields}
          total={total}
          page={page}
          pageSize={PAGE_SIZE}
          params={params}
          canPublishCompany={canPublishCompany}
          provinces={options.provinces}
        />
      </KnowledgeListShell>
    );
  } else if (tab === "tieu-chi") {
    const scope = sp.scope && sp.scope in CRITERIA_SCOPE_LABELS ? (sp.scope as CriteriaRow["scope"]) : undefined;
    const and: Prisma.HiringCriteriaWhereInput[] = [];
    if (field) and.push({ OR: [{ fieldId: field }, { role: { fieldId: field } }, { company: { fieldId: field } }] });
    if (q)
      and.push({
        OR: [
          { title: { contains: q, mode: ci } },
          { role: { name: { contains: q, mode: ci } } },
          { company: { name: { contains: q, mode: ci } } },
          { field: { name: { contains: q, mode: ci } } },
        ],
      });
    const where: Prisma.HiringCriteriaWhereInput = {
      ...(status ? { status } : {}),
      ...(scope ? { scope } : {}),
      ...(province === NATIONWIDE_FILTER
        ? { provinceId: null }
        : province
          ? { provinceId: province }
          : region
            ? { province: { region } }
            : {}),
      ...(and.length ? { AND: and } : {}),
    };
    const [total, rows] = await Promise.all([
      db.hiringCriteria.count({ where }),
      db.hiringCriteria.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          field: { select: { name: true } },
          role: { select: { name: true } },
          company: { select: { name: true } },
        },
      }),
    ]);
    const names = await updaterNames(rows.map((r) => r.updatedBy));
    const data: CriteriaRow[] = rows.map((r) => {
      const items = Array.isArray(r.items) ? (r.items as Array<{ kind?: unknown }>) : [];
      return {
        id: r.id,
        title: r.title,
        scope: r.scope,
        targetName: [r.field?.name, r.role?.name, r.company?.name].filter(Boolean).join(" · ") || "-",
        provinceId: r.provinceId,
        provinceName: r.provinceId ? (provinceName.get(r.provinceId) ?? "-") : null,
        hasCompany: Boolean(r.companyId),
        seniority: r.seniority,
        items: items.length,
        must: items.filter((i) => i && i.kind === "must").length,
        version: r.version,
        status: r.status,
        updatedLabel: formatRelative(r.updatedAt, now),
        updatedBy: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
      };
    });
    body = (
      <KnowledgeListShell>
        <KnowledgeToolbar
          key={tab}
          params={params}
          fields={options.fields}
          total={total}
          unit="bộ tiêu chí"
          searchPlaceholder="Tìm theo tiêu đề, vị trí, công ty"
          showScope
          provinces={options.provinces}
          nationwideFilter
        />
        <CriteriaTab
          rows={data}
          total={total}
          page={page}
          pageSize={PAGE_SIZE}
          params={params}
          canPublishCompany={canPublishCompany}
          provinces={options.provinces}
        />
      </KnowledgeListShell>
    );
  } else {
    const and: Prisma.CvGuidelineWhereInput[] = [];
    if (field) and.push({ OR: [{ fieldId: field }, { role: { fieldId: field } }] });
    if (q)
      and.push({
        OR: [{ title: { contains: q, mode: ci } }, { role: { name: { contains: q, mode: ci } } }],
      });
    const where: Prisma.CvGuidelineWhereInput = { ...(status ? { status } : {}), ...(and.length ? { AND: and } : {}) };
    const [total, rows] = await Promise.all([
      db.cvGuideline.count({ where }),
      db.cvGuideline.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: { field: { select: { name: true } }, role: { select: { name: true } } },
      }),
    ]);
    const names = await updaterNames(rows.map((r) => r.updatedBy));
    const data: GuidelineRow[] = rows.map((r) => ({
      id: r.id,
      title: r.title,
      targetName: r.role?.name ?? r.field?.name ?? "-",
      isFieldDefault: !r.roleId,
      seniority: r.seniority,
      pages: r.pages,
      sections: Array.isArray(r.sections) ? r.sections.length : 0,
      version: r.version,
      status: r.status,
      updatedLabel: formatRelative(r.updatedAt, now),
      updatedBy: r.updatedBy ? (names.get(r.updatedBy) ?? null) : null,
    }));
    body = (
      <KnowledgeListShell>
        <KnowledgeToolbar
          key={tab}
          params={params}
          fields={options.fields}
          total={total}
          unit="bố cục"
          searchPlaceholder="Tìm theo tiêu đề, vị trí"
        />
        <GuidelinesTab rows={data} total={total} page={page} pageSize={PAGE_SIZE} params={params} />
      </KnowledgeListShell>
    );
  }

  const primary = options.fields.length ? PRIMARY[tab] : { href: "/admin/danh-muc?tab=linh-vuc", label: "Thêm ngành" };
  return (
    <>
      <PageHeader
        title="Kho tri thức"
        description="Tiêu chí tuyển dụng, bố cục CV và thông tin công ty - MCP chỉ trả về phần đã xuất bản."
        more={
          <MoreMenu
            items={[
              { label: "Nhập liệu bằng AI", icon: DatabaseImportIcon, href: "/admin/tri-thuc/nhap-lieu" },
              { label: "Quản lý ngành", icon: Layers01Icon, href: "/admin/danh-muc?tab=linh-vuc" },
            ]}
          />
        }
        action={
          <PrimaryLink href={primary.href} icon={Add01Icon}>
            {primary.label}
          </PrimaryLink>
        }
      />
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        <KpiCard
          label="Vị trí đã xuất bản"
          value={formatNumber(kpi.roles)}
          hint={`/ ${formatNumber(kpi.rolesTotal)} vị trí`}
        />
        <KpiCard
          label="Công ty đã xuất bản"
          value={formatNumber(kpi.companies)}
          hint={`/ ${formatNumber(kpi.companiesTotal)} công ty`}
        />
        <KpiCard
          label="Bộ tiêu chí đã xuất bản"
          value={formatNumber(kpi.criteria)}
          hint={`/ ${formatNumber(kpi.criteriaTotal)} bộ`}
        />
        <KpiCard
          label="Bố cục đã xuất bản"
          value={formatNumber(kpi.guidelines)}
          hint={`/ ${formatNumber(kpi.guidelinesTotal)} bố cục`}
        />
        <KpiCard
          label="Bản nháp"
          value={formatNumber(kpi.drafts)}
          tone={kpi.pendingAi ? "warning" : "default"}
          hint={kpi.pendingAi ? `${formatNumber(kpi.pendingAi)} bản nháp AI chờ duyệt` : "Cần rà rồi xuất bản"}
          className="col-span-2 lg:col-span-1"
        />
      </div>
      <nav aria-label="Loại tri thức" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-4xl bg-muted p-1">
        {TABS.map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={`/admin/tri-thuc?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "rounded-4xl px-4 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground",
              tab === t.id && "bg-background text-foreground shadow-sm",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {body}
    </>
  );
}

async function loadKpi() {
  const [roles, companies, criteria, guidelines, pendingAi] = await Promise.all([
    db.jobRole.groupBy({ by: ["status"], _count: { _all: true } }),
    db.company.groupBy({ by: ["status"], _count: { _all: true } }),
    db.hiringCriteria.groupBy({ by: ["status"], _count: { _all: true } }),
    db.cvGuideline.groupBy({ by: ["status"], _count: { _all: true } }),
    db.knowledgeDraft.count({ where: { status: "PENDING" } }),
  ]);
  type G = Array<{ status: KStatus; _count: { _all: number } }>;
  const of = (g: G, s: KStatus) => g.find((x) => x.status === s)?._count._all ?? 0;
  const total = (g: G) => g.reduce((a, x) => a + x._count._all, 0);
  return {
    roles: of(roles, "PUBLISHED"),
    rolesTotal: total(roles),
    companies: of(companies, "PUBLISHED"),
    companiesTotal: total(companies),
    criteria: of(criteria, "PUBLISHED"),
    criteriaTotal: total(criteria),
    guidelines: of(guidelines, "PUBLISHED"),
    guidelinesTotal: total(guidelines),
    drafts: [roles, companies, criteria, guidelines].reduce((a, g) => a + of(g, "DRAFT"), 0),
    pendingAi,
  };
}

/* ---------------- Tổng quan theo ngành ---------------- */

type Count = { total: number; published: number };
const emptyCount = (): Count => ({ total: 0, published: 0 });

async function overview(fields: Array<{ id: string; name: string }>) {
  const live = { status: { not: "ARCHIVED" as const } };
  const [roles, companies, criteria, guidelines] = await Promise.all([
    db.jobRole.findMany({ where: live, select: { id: true, fieldId: true, status: true } }),
    db.company.findMany({ where: live, select: { fieldId: true, status: true } }),
    db.hiringCriteria.findMany({
      where: live,
      select: {
        status: true,
        scope: true,
        fieldId: true,
        roleId: true,
        role: { select: { fieldId: true } },
        company: { select: { fieldId: true } },
      },
    }),
    db.cvGuideline.findMany({
      where: live,
      select: { status: true, fieldId: true, roleId: true, role: { select: { fieldId: true } } },
    }),
  ]);

  const stats = new Map(
    fields.map((f) => [
      f.id,
      { roles: emptyCount(), companies: emptyCount(), criteria: emptyCount(), guidelines: emptyCount() },
    ]),
  );
  const bump = (
    fieldId: string | null | undefined,
    key: "roles" | "companies" | "criteria" | "guidelines",
    s: KStatus,
  ) => {
    const st = fieldId ? stats.get(fieldId) : undefined;
    if (!st) return;
    st[key].total++;
    if (s === "PUBLISHED") st[key].published++;
  };
  for (const r of roles) bump(r.fieldId, "roles", r.status);
  for (const c of companies) bump(c.fieldId, "companies", c.status);
  for (const c of criteria) bump(c.fieldId ?? c.role?.fieldId ?? c.company?.fieldId, "criteria", c.status);
  for (const g of guidelines) bump(g.fieldId ?? g.role?.fieldId, "guidelines", g.status);

  const rolesWithCriteria = new Set(criteria.map((c) => c.roleId).filter(Boolean));
  const rolesWithGuideline = new Set(guidelines.map((g) => g.roleId).filter(Boolean));
  const fieldDefaults = new Set(guidelines.filter((g) => !g.roleId).map((g) => g.fieldId));

  if (!fields.length) {
    return (
      <section className="rounded-2xl border bg-card">
        <EmptyState
          icon={Layers01Icon}
          title="Chưa có ngành nào"
          description="Kho tri thức dùng danh mục Lĩnh vực làm ngành. Bạn thêm ngành trước bằng nút ở đầu trang."
        />
      </section>
    );
  }

  const rowsData = fields.map((f) => {
    const st = stats.get(f.id)!;
    const fieldRoles = roles.filter((r) => r.fieldId === f.id);
    const noCriteria = fieldRoles.filter((r) => !rolesWithCriteria.has(r.id));
    const noGuideline = fieldRoles.filter((r) => !rolesWithGuideline.has(r.id));
    const hints: Array<{ label: string; href: string }> = [];
    if (!fieldRoles.length)
      hints.push({ label: "Thêm vị trí", href: `/admin/tri-thuc?tab=vi-tri&moi=1&field=${f.id}` });
    if (noCriteria.length)
      hints.push({
        label: `Thêm tiêu chí (còn ${formatNumber(noCriteria.length)} vị trí)`,
        href: `/admin/tri-thuc/tieu-chi/moi?scope=ROLE&roleId=${noCriteria[0].id}`,
      });
    if (noGuideline.length && !fieldDefaults.has(f.id))
      hints.push({ label: "Thêm bố cục CV", href: `/admin/tri-thuc/bo-cuc/moi?fieldId=${f.id}` });
    return { f, st, hints };
  });

  const cell = (c: Count) => (
    <span className="flex flex-col items-end">
      <span className="font-mono tabular">{formatNumber(c.total)}</span>
      <span className="text-xs text-muted-foreground">{formatNumber(c.published)} đã xuất bản</span>
    </span>
  );
  const hintsNode = (hints: Array<{ label: string; href: string }>) =>
    hints.length ? (
      <span className="flex flex-wrap gap-1.5">
        {hints.map((h) => (
          <Link
            key={h.href}
            prefetch={false}
            href={h.href}
            className="inline-flex h-6 items-center rounded-4xl bg-warning/20 px-2.5 text-xs font-semibold text-warning-foreground hover:bg-warning/30"
          >
            {h.label}
          </Link>
        ))}
      </span>
    ) : (
      <ToneBadge tone="success">Đủ nội dung cơ bản</ToneBadge>
    );

  return (
    <section className="overflow-hidden rounded-2xl border bg-card">
      <div className="hidden overflow-x-auto lg:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left text-xs font-semibold text-muted-foreground">
              <th className="px-5 py-3">Ngành</th>
              <th className="px-3 py-3 text-right">Vị trí</th>
              <th className="px-3 py-3 text-right">Bộ tiêu chí</th>
              <th className="px-3 py-3 text-right">Bố cục CV</th>
              <th className="px-3 py-3 text-right">Công ty</th>
              <th className="px-5 py-3">Gợi ý bổ sung</th>
            </tr>
          </thead>
          <tbody>
            {rowsData.map(({ f, st, hints }) => (
              <tr key={f.id} className="border-b last:border-0 hover:bg-muted/40">
                <td className="px-5 py-3">
                  <Link
                    prefetch={false}
                    href={`/admin/tri-thuc?tab=vi-tri&field=${f.id}`}
                    className="font-semibold hover:text-primary"
                  >
                    {f.name}
                  </Link>
                </td>
                <td className="px-3 py-3 text-right">{cell(st.roles)}</td>
                <td className="px-3 py-3 text-right">{cell(st.criteria)}</td>
                <td className="px-3 py-3 text-right">{cell(st.guidelines)}</td>
                <td className="px-3 py-3 text-right">{cell(st.companies)}</td>
                <td className="px-5 py-3">{hintsNode(hints)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col divide-y lg:hidden">
        {rowsData.map(({ f, st, hints }) => (
          <li key={f.id} className="flex flex-col gap-2 p-4">
            <Link prefetch={false} href={`/admin/tri-thuc?tab=vi-tri&field=${f.id}`} className="font-semibold">
              {f.name}
            </Link>
            <span className="text-xs text-muted-foreground">
              {formatNumber(st.roles.total)} vị trí · {formatNumber(st.criteria.total)} bộ tiêu chí ·{" "}
              {formatNumber(st.guidelines.total)} bố cục · {formatNumber(st.companies.total)} công ty
            </span>
            {hintsNode(hints)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ---------------- Độ phủ theo nơi làm việc ---------------- */

/**
 * Số bộ tiêu chí (chưa lưu trữ) và số công ty theo tỉnh/thành, nhóm theo miền - để admin thấy nơi còn thiếu.
 * Bộ "Toàn quốc" (provinceId = null) dùng chung khi tỉnh chưa có bộ riêng.
 */
async function locationOverview(provinces: ProvinceOpt[]) {
  const live = { status: { not: "ARCHIVED" as const } };
  const [criteria, companyCounts] = await Promise.all([
    db.hiringCriteria.groupBy({ by: ["provinceId", "status"], where: live, _count: { _all: true } }),
    db.province.findMany({ select: { id: true, _count: { select: { companies: { where: live } } } } }),
  ]);
  const stat = new Map<string, Count>();
  for (const g of criteria) {
    const key = g.provinceId ?? NATIONWIDE_FILTER;
    const st = stat.get(key) ?? emptyCount();
    st.total += g._count._all;
    if (g.status === "PUBLISHED") st.published += g._count._all;
    stat.set(key, st);
  }
  const companies = new Map(companyCounts.map((p) => [p.id, p._count.companies]));
  const of = (id: string) => stat.get(id) ?? emptyCount();
  const nationwide = of(NATIONWIDE_FILTER);
  const shown = provinces.filter((p) => p.isActive || of(p.id).total || companies.get(p.id));
  const groups = [
    ...REGIONS.map((r) => ({ key: r as string, label: REGION_LABELS[r], region: r as RegionKey | null })),
    { key: "other", label: OTHER_REGION_LABEL, region: null },
  ]
    .map((g) => ({ ...g, items: shown.filter((p) => p.region === g.region) }))
    .filter((g) => g.items.length);
  const href = (q: string) => `/admin/tri-thuc?tab=tieu-chi&${q}`;
  const missing = shown.filter((p) => p.isActive && !p.isRemote && !of(p.id).total);
  /** Tỉnh chưa có bộ riêng → mở form thêm bộ tiêu chí điền sẵn nơi làm việc. */
  const addHref = (id: string) => `/admin/tri-thuc/tieu-chi/moi?provinceId=${id}`;
  const units = (criteriaN: number, companiesN: number) => (
    <span className="shrink-0 font-mono text-xs tabular">
      <span className={criteriaN ? "font-semibold" : "text-muted-foreground"}>{formatNumber(criteriaN)}</span>
      <span className="sr-only"> bộ tiêu chí,</span>
      <span className="text-muted-foreground">
        <span aria-hidden> · </span>
        {formatNumber(companiesN)}
      </span>
      <span className="sr-only"> công ty</span>
    </span>
  );

  return (
    <section className="flex flex-col gap-4 rounded-2xl border bg-card p-4 md:p-5" aria-labelledby="geo-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 id="geo-title" className="font-semibold">
            Độ phủ theo nơi làm việc
          </h2>
          <p className="text-sm text-muted-foreground">
            Số bộ tiêu chí · số công ty theo tỉnh/thành (không tính mục lưu trữ). Tỉnh chưa có bộ riêng dùng bộ Toàn
            quốc.
          </p>
        </div>
        <Link
          prefetch={false}
          href={href(`province=${NATIONWIDE_FILTER}`)}
          className="flex flex-col items-end rounded-2xl bg-muted/60 px-4 py-2 hover:bg-muted"
        >
          <span className="text-xs text-muted-foreground">Bộ tiêu chí Toàn quốc</span>
          <span className="font-mono text-lg font-semibold tabular">{formatNumber(nationwide.total)}</span>
          <span className="text-xs text-muted-foreground">{formatNumber(nationwide.published)} đã xuất bản</span>
        </Link>
      </div>
      {missing.length ? (
        <details className="group rounded-xl border px-3">
          <summary className="flex cursor-pointer flex-wrap items-center gap-2 py-2 text-sm text-muted-foreground">
            <ToneBadge tone="warning">{formatNumber(missing.length)} tỉnh/thành</ToneBadge> chưa có bộ tiêu chí riêng -
            xem danh sách
          </summary>
          <ul className="flex flex-wrap gap-1.5 pb-3" aria-label="Tỉnh/thành chưa có bộ tiêu chí riêng">
            {missing.map((p) => (
              <li key={p.id}>
                <Link
                  prefetch={false}
                  href={addHref(p.id)}
                  className="inline-flex h-7 items-center rounded-4xl bg-muted px-3 text-xs font-medium hover:bg-muted/70 hover:text-primary"
                >
                  {p.name}
                  <span className="sr-only">: thêm bộ tiêu chí</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {groups.map((g) => {
          const total = g.items.reduce((a, p) => a + of(p.id).total, 0);
          return (
            <div key={g.key} className="flex min-w-0 flex-col rounded-xl border">
              {g.region ? (
                <Link
                  prefetch={false}
                  href={href(`region=${g.region}`)}
                  className="flex items-center justify-between gap-2 border-b px-3 py-2 text-sm font-semibold hover:text-primary"
                >
                  {g.label}
                  <span className="font-mono tabular">
                    {formatNumber(total)}
                    <span className="sr-only"> bộ tiêu chí</span>
                  </span>
                </Link>
              ) : (
                <span className="flex items-center justify-between gap-2 border-b px-3 py-2 text-sm font-semibold">
                  {g.label}
                  <span className="font-mono tabular">
                    {formatNumber(total)}
                    <span className="sr-only"> bộ tiêu chí</span>
                  </span>
                </span>
              )}
              <p
                aria-hidden
                className="flex justify-between gap-2 px-3 pt-1.5 text-[11px] font-semibold text-muted-foreground"
              >
                <span>Tỉnh/thành</span>
                <span>Tiêu chí · Công ty</span>
              </p>
              <ul className="flex flex-col py-1">
                {g.items.map((p) => {
                  const c = of(p.id);
                  const co = companies.get(p.id) ?? 0;
                  // Chưa có bộ riêng (tỉnh đang dùng) → link thẳng tới form thêm bộ tiêu chí cho tỉnh đó.
                  const add = !c.total && p.isActive;
                  return (
                    <li key={p.id}>
                      <Link
                        prefetch={false}
                        href={add ? addHref(p.id) : href(`province=${p.id}`)}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm hover:bg-muted/50"
                      >
                        <span className={cn("truncate", !c.total && "text-muted-foreground")}>
                          {p.name}
                          {!p.isActive ? <span className="text-xs"> (đã ẩn)</span> : null}
                          {add ? <span className="sr-only">: chưa có bộ riêng, thêm bộ tiêu chí</span> : null}
                        </span>
                        {units(c.total, co)}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
  );
}
