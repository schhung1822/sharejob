import Link from "next/link";
import { db } from "@/lib/db";
import { can } from "@/server/auth/rbac";
import { requireAdmin } from "@/server/auth/session";
import { PageHeader } from "@/components/page";
import { cn } from "@/lib/utils";
import { parsePage } from "../_components/ui";
import { FieldsTab, PendingTab, ProvincesTab, SchoolsTab, SkillsTab } from "./catalog-client";

export const metadata = { title: "Danh mục" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "linh-vuc", label: "Lĩnh vực" },
  { id: "truong-hoc", label: "Trường học" },
  { id: "ky-nang", label: "Kỹ năng" },
  { id: "tinh-thanh", label: "Tỉnh/thành" },
  { id: "cho-duyet", label: "Chờ duyệt" },
] as const;

const SCHOOL_PAGE = 50;

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const viewer = await requireAdmin("catalog.manage");
  const canUsers = can(viewer.admin.role, "candidates.view");
  const sp = await searchParams;
  const tab = TABS.some((t) => t.id === sp.tab) ? (sp.tab as (typeof TABS)[number]["id"]) : "linh-vuc";
  const pendingCount = (
    await Promise.all([
      db.fieldCategory.count({ where: { status: "PENDING" } }),
      db.school.count({ where: { status: "PENDING" } }),
      db.skillCatalog.count({ where: { status: "PENDING" } }),
    ])
  ).reduce((a, b) => a + b, 0);

  let body: React.ReactNode = null;
  if (tab === "linh-vuc") {
    const fields = await db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      include: { _count: { select: { candidates: true, skills: true } } },
    });
    body = (
      <FieldsTab
        canUsers={canUsers}
        fields={fields.map((f) => ({
          id: f.id,
          name: f.name,
          slug: f.slug,
          description: f.description,
          keywords: f.keywords,
          candidates: f._count.candidates,
          skills: f._count.skills,
        }))}
      />
    );
  } else if (tab === "truong-hoc") {
    const page = parsePage(sp.page);
    const where = {
      status: "ACTIVE" as const,
      ...(sp.q
        ? {
            OR: [
              { name: { contains: sp.q, mode: "insensitive" as const } },
              { shortName: { contains: sp.q, mode: "insensitive" as const } },
              { city: { contains: sp.q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    };
    const [total, schools] = await Promise.all([
      db.school.count({ where }),
      db.school.findMany({
        where,
        orderBy: { name: "asc" },
        skip: (page - 1) * SCHOOL_PAGE,
        take: SCHOOL_PAGE,
        include: { _count: { select: { candidates: true } } },
      }),
    ]);
    body = (
      <SchoolsTab
        canUsers={canUsers}
        schools={schools.map((s) => ({
          id: s.id,
          name: s.name,
          shortName: s.shortName,
          city: s.city,
          candidates: s._count.candidates,
        }))}
        total={total}
        page={page}
        pageSize={SCHOOL_PAGE}
        params={sp}
      />
    );
  } else if (tab === "ky-nang") {
    const [skills, fields] = await Promise.all([
      db.skillCatalog.findMany({
        where: { status: "ACTIVE" },
        orderBy: { name: "asc" },
        include: { field: { select: { name: true } } },
      }),
      db.fieldCategory.findMany({
        where: { status: "ACTIVE" },
        orderBy: [{ order: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      }),
    ]);
    body = (
      <SkillsTab
        skills={skills.map((s) => ({ id: s.id, name: s.name, fieldId: s.fieldId, fieldName: s.field?.name ?? null }))}
        fields={fields}
      />
    );
  } else if (tab === "tinh-thanh") {
    const [provinces, interests] = await Promise.all([
      db.province.findMany({
        orderBy: [{ order: "asc" }, { name: "asc" }],
        include: { _count: { select: { criteria: true, companies: true } } },
      }),
      db.jobInterest.groupBy({ by: ["refId"], where: { kind: "PROVINCE" }, _count: { _all: true } }),
    ]);
    const interestCount = new Map(interests.map((i) => [i.refId, i._count._all]));
    body = (
      <ProvincesTab
        provinces={provinces.map((p) => ({
          id: p.id,
          slug: p.slug,
          name: p.name,
          region: p.region,
          aliases: p.aliases,
          isRemote: p.isRemote,
          isActive: p.isActive,
          criteria: p._count.criteria,
          companies: p._count.companies,
          interests: interestCount.get(p.id) ?? 0,
        }))}
      />
    );
  } else {
    const [pf, ps, pk, af, as] = await Promise.all([
      db.fieldCategory.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        include: { _count: { select: { candidates: true } } },
      }),
      db.school.findMany({
        where: { status: "PENDING" },
        orderBy: { createdAt: "asc" },
        include: { _count: { select: { candidates: true } } },
      }),
      db.skillCatalog.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "asc" } }),
      db.fieldCategory.findMany({
        where: { status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: { id: true, name: true },
      }),
      db.school.findMany({ where: { status: "ACTIVE" }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    ]);
    body = (
      <PendingTab
        items={[
          ...pf.map((f) => ({
            kind: "field" as const,
            id: f.id,
            name: f.name,
            candidates: f._count.candidates,
            createdAt: f.createdAt.toISOString(),
          })),
          ...ps.map((s) => ({
            kind: "school" as const,
            id: s.id,
            name: s.name,
            candidates: s._count.candidates,
            createdAt: s.createdAt.toISOString(),
          })),
          ...pk.map((k) => ({
            kind: "skill" as const,
            id: k.id,
            name: k.name,
            candidates: 0,
            createdAt: k.createdAt.toISOString(),
          })),
        ]}
        fields={af}
        schools={as}
      />
    );
  }

  return (
    <>
      <PageHeader
        title="Danh mục"
        description="Lĩnh vực, trường học, kỹ năng ứng viên chọn khi nhập hồ sơ và tỉnh/thành dùng cho kho tri thức."
      />
      <nav aria-label="Loại danh mục" className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-4xl bg-muted p-1">
        {TABS.map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={`/admin/danh-muc?tab=${t.id}`}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "rounded-4xl px-4 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground",
              tab === t.id && "bg-background text-foreground shadow-sm",
            )}
          >
            {t.label}
            {t.id === "cho-duyet" && pendingCount ? (
              <span className="ml-1.5 rounded-full bg-primary px-1.5 py-0.5 text-[11px] text-primary-foreground tabular">
                {pendingCount}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
      {body}
    </>
  );
}
