import { SentIcon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { can } from "@/server/auth/rbac";
import { buildCandidateWhere, type CandidateFilter } from "@/server/candidates/filter";
import { isJobSeeking } from "@/server/candidates/interest";
import { isAccountRole } from "@/lib/account-role";
import { SENIORITIES, type Seniority } from "@/server/knowledge/schema";
import { getSetting } from "@/server/settings";
import { PageHeader, PrimaryLink } from "@/components/page";
import { parsePage } from "../_components/ui";
import { CandidatesView, type CandidateRow } from "./candidates-view";

export const metadata = { title: "Ứng viên" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

type SP = Record<string, string | undefined>;

function filterFromParams(sp: SP, interest: boolean): CandidateFilter {
  const f: CandidateFilter = {};
  if (sp.q) f.q = sp.q;
  if (sp.field) f.fieldIds = [sp.field];
  if (sp.school) f.schoolIds = [sp.school];
  if (sp.tag) f.tagIds = [sp.tag];
  if (sp.status === "LOCKED" || sp.status === "ACTIVE") f.status = [sp.status];
  if (sp.consent === "email") f.marketingEmail = true;
  if (sp.consent === "zns") f.marketingZns = true;
  if (sp.consent === "none") {
    f.marketingEmail = false;
    f.marketingZns = false;
  }
  if (sp.profile === "yes") f.hasProfile = true;
  if (sp.profile === "no") f.hasProfile = false;
  if (isAccountRole(sp.role)) f.role = sp.role;
  if (sp.from ?? sp.createdFrom) f.createdFrom = sp.from ?? sp.createdFrom;
  if (sp.to ?? sp.createdTo) f.createdTo = sp.to ?? sp.createdTo;
  if (sp.channel) f.channel = sp.channel;
  if (sp.utmSource) f.utmSource = sp.utmSource;
  if (sp.utmCampaign) f.utmCampaign = sp.utmCampaign;
  if (sp.minCv && Number(sp.minCv) > 0) f.minCv = Number(sp.minCv);
  if (sp.city) f.city = sp.city;
  // Nhu cầu tìm việc (từ Kết nối AI) - dữ liệu hành vi, chỉ admin có quyền mcp.view
  if (!interest) return f;
  if (sp.seeking === "yes") f.jobSeeking = true;
  if (sp.seeking === "no") f.jobSeeking = false;
  if (sp.iField) f.interestFieldIds = [sp.iField];
  if (sp.iRole) f.interestRoleIds = [sp.iRole];
  if (sp.iCompany) f.interestCompanyIds = [sp.iCompany];
  if (sp.iProvince) f.interestProvinceIds = [sp.iProvince];
  if (sp.iLevel && (SENIORITIES as readonly string[]).includes(sp.iLevel))
    f.interestSeniorities = [sp.iLevel as Seniority];
  return f;
}

export default async function CandidatesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const viewer = await requireAdmin("candidates.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  // Nhu cầu tìm việc (badge, bộ lọc) = dữ liệu hành vi từ Kết nối AI → chỉ admin có quyền mcp.view
  const canInterest = can(viewer.admin.role, "mcp.view");
  const filter = filterFromParams(sp, canInterest);
  const where = await buildCandidateWhere(filter);
  const showPii = can(viewer.admin.role, "candidates.viewPii");

  const [total, users, fields, schools, tags, roles, companies, provinces, mcp] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        admin: { select: { role: true } },
        roles: { select: { role: true }, orderBy: { createdAt: "asc" } },
        profile: {
          include: {
            fields: { include: { field: { select: { name: true } } } },
            schools: { include: { school: { select: { name: true, shortName: true } } } },
          },
        },
        tags: { include: { tag: true } },
        _count: { select: { cvs: true } },
      },
    }),
    db.fieldCategory.findMany({
      where: { status: "ACTIVE" },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    }),
    db.school.findMany({
      where: { status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: { id: true, name: true, shortName: true },
    }),
    db.tag.findMany({ orderBy: { name: "asc" } }),
    db.jobRole.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
      take: 2000,
    }),
    db.company.findMany({
      where: { status: "PUBLISHED" },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
      take: 2000,
    }),
    db.province.findMany({
      where: { isActive: true },
      orderBy: [{ order: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true, region: true, aliases: true, isRemote: true, isActive: true },
    }),
    getSetting("mcp"),
  ]);

  const rows: CandidateRow[] = users.map((u) => {
    const name = decryptOptional(u.profile?.fullNameEnc) ?? decryptOptional(u.nameEnc) ?? "(chưa có tên)";
    const email = decryptOptional(u.profile?.workEmailEnc) ?? decryptOptional(u.emailEnc) ?? "";
    const phone = decryptOptional(u.profile?.phoneEnc) ?? "";
    return {
      id: u.id,
      name,
      email: showPii ? email : maskEmail(email),
      phone: phone ? (showPii ? phone : maskPhone(phone)) : "",
      fields: u.profile?.fields.map((f) => f.field.name) ?? [],
      school: u.profile?.schools.map((s) => s.school.shortName || s.school.name)[0] ?? null,
      cvCount: u._count.cvs,
      marketingEmail: u.marketingEmail,
      marketingZns: u.marketingZns,
      tags: u.tags.map((t) => ({ id: t.tag.id, name: t.tag.name, color: t.tag.color })),
      createdAt: u.createdAt.toISOString(),
      status: u.status === "LOCKED" ? "LOCKED" : "ACTIVE",
      hasProfile: Boolean(u.profile?.isComplete),
      isAdmin: Boolean(u.admin),
      roles: u.roles.map((r) => r.role),
      jobSeeking: canInterest && isJobSeeking(u, mcp.jobSeekingDays),
    };
  });

  const role = viewer.admin.role;
  return (
    <>
      <PageHeader
        title="Ứng viên"
        description="Tìm, lọc, phân loại và gửi tin cho ứng viên theo phân khúc."
        action={
          can(role, "campaigns.send") ? (
            <PrimaryLink href="/admin/chien-dich/moi" icon={SentIcon}>
              Tạo chiến dịch
            </PrimaryLink>
          ) : undefined
        }
      />
      <CandidatesView
        rows={rows}
        total={total}
        page={page}
        pageSize={PAGE_SIZE}
        params={sp}
        filter={filter}
        options={{
          fields,
          schools: schools.map((s) => ({ id: s.id, name: s.shortName ? `${s.name} (${s.shortName})` : s.name })),
          tags,
          roles,
          companies,
          provinces,
        }}
        perms={{
          edit: can(role, "candidates.edit"),
          del: can(role, "candidates.delete"),
          exp: can(role, "candidates.export"),
          segment: can(role, "campaigns.send"),
          interest: canInterest,
        }}
      />
    </>
  );
}
