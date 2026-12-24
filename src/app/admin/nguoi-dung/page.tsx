import Link from "next/link";
import { Key01Icon, SentIcon } from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_LABELS, can } from "@/server/auth/rbac";
import { buildCandidateWhere, type CandidateFilter } from "@/server/candidates/filter";
import { isJobSeeking } from "@/server/candidates/interest";
import { isAccountRole } from "@/lib/account-role";
import { USER_TABS, userTabHref, userTabOf, type UserTab } from "@/lib/user-tabs";
import { formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SENIORITIES, type Seniority } from "@/server/knowledge/schema";
import { getSetting } from "@/server/settings";
import { PageHeader, PrimaryLink } from "@/components/page";
import { parsePage } from "../_components/ui";
import { UsersView, type UserRow } from "./users-view";

export const metadata = { title: "Người dùng" };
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
  if (sp.role === "ADMIN") f.isAdmin = true;
  if (sp.role === "NONE") f.noRole = true;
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

/** Số tài khoản ở từng mục, không tính bộ lọc đang bật. */
async function tabCounts(): Promise<Record<UserTab, number>> {
  const [all, admin, none, byRole] = await Promise.all([
    buildCandidateWhere({}).then((where) => db.user.count({ where })),
    buildCandidateWhere({ isAdmin: true }).then((where) => db.user.count({ where })),
    buildCandidateWhere({ noRole: true }).then((where) => db.user.count({ where })),
    buildCandidateWhere({}).then((user) =>
      db.userRole.groupBy({ by: ["role"], where: { user }, _count: { _all: true } }),
    ),
  ]);
  const of = (role: string) => byRole.find((r) => r.role === role)?._count._all ?? 0;
  return {
    ALL: all,
    CANDIDATE: of("CANDIDATE"),
    EMPLOYER: of("EMPLOYER"),
    COLLABORATOR: of("COLLABORATOR"),
    ADMIN: admin,
    NONE: none,
  };
}

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const viewer = await requireAdmin("candidates.view");
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const tab = userTabOf(sp.role);
  // Nhu cầu tìm việc (badge, bộ lọc) = dữ liệu hành vi từ Kết nối AI → chỉ admin có quyền mcp.view
  const canInterest = can(viewer.admin.role, "mcp.view");
  const filter = filterFromParams(sp, canInterest);
  const where = await buildCandidateWhere(filter);
  const showPii = can(viewer.admin.role, "candidates.viewPii");
  const canJobs = can(viewer.admin.role, "jobs.view");
  const canReferrals = can(viewer.admin.role, "referrals.view");

  const [counts, total, users, fields, schools, tags, roles, companies, provinces, mcp] = await Promise.all([
    tabCounts(),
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
        employers: {
          where: { managed: false },
          orderBy: { createdAt: "asc" },
          select: {
            name: true,
            verifyStatus: true,
            _count: { select: { postings: { where: { status: "PUBLISHED", deadline: { gt: new Date() } } } } },
          },
        },
        collaborator: {
          select: { status: true, _count: { select: { referrals: { where: { revokedAt: null } } } } },
        },
        _count: { select: { cvs: true, placements: true } },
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

  const rows: UserRow[] = users.map((u) => {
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
      adminRole: u.admin ? ROLE_LABELS[u.admin.role] : null,
      roles: u.roles.map((r) => r.role),
      jobSeeking: canInterest && isJobSeeking(u, mcp.jobSeekingDays),
      lastLogin: u.lastLoginAt ? formatRelative(u.lastLoginAt) : null,
      companies: canJobs ? u.employers.map((e) => ({ name: e.name, status: e.verifyStatus })) : [],
      livePostings: canJobs ? u.employers.reduce((s, e) => s + e._count.postings, 0) : 0,
      program:
        canReferrals && u.collaborator
          ? {
              status: u.collaborator.status,
              referrals: u.collaborator._count.referrals,
              placements: u._count.placements,
            }
          : null,
    };
  });

  const role = viewer.admin.role;
  const managesAdmins = can(role, "admins.manage");
  // Tài khoản quản trị viên chỉ chủ sở hữu mới khoá, gắn thẻ hàng loạt hay xoá được (máy chủ cũng kiểm tra)
  const canTouch = tab !== "ADMIN" || managesAdmins;
  return (
    <>
      <PageHeader
        title="Người dùng"
        description="Mọi tài khoản trên website, chia theo vai trò. Tài khoản có hai vai trò nằm ở cả hai mục."
        action={
          tab === "ADMIN" && managesAdmins ? (
            <PrimaryLink href="/admin/quan-tri-vien" icon={Key01Icon}>
              Phân quyền
            </PrimaryLink>
          ) : can(role, "campaigns.send") ? (
            <PrimaryLink href="/admin/chien-dich/moi" icon={SentIcon}>
              Tạo chiến dịch
            </PrimaryLink>
          ) : undefined
        }
      />
      <nav aria-label="Chọn vai trò" className="flex flex-wrap gap-2">
        {USER_TABS.map((t) => (
          <Link
            prefetch={false}
            key={t.id}
            href={userTabHref(t.id, sp)}
            aria-current={tab === t.id ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center gap-1.5 rounded-4xl px-4 py-2 text-sm font-semibold",
              tab === t.id ? "bg-foreground text-background" : "border bg-card hover:bg-muted",
            )}
          >
            {t.label}
            <span className={cn("tabular", tab === t.id ? "opacity-75" : "text-muted-foreground")}>
              {formatNumber(counts[t.id])}
            </span>
          </Link>
        ))}
      </nav>
      <UsersView
        key={tab}
        tab={tab}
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
          edit: canTouch && can(role, "candidates.edit"),
          del: canTouch && can(role, "candidates.delete"),
          exp: can(role, "candidates.export"),
          segment: can(role, "campaigns.send"),
          interest: canInterest,
          jobs: canJobs,
          referrals: canReferrals,
        }}
      />
    </>
  );
}
