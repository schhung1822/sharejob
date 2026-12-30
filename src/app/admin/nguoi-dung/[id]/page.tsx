import { channelLabel } from "@/server/tracking/events";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auditActionLabel } from "@/lib/audit-labels";
import { db } from "@/lib/db";
import { decryptOptional, maskEmail, maskPhone } from "@/lib/crypto";
import { requireAdmin } from "@/server/auth/session";
import { ROLE_LABELS, can } from "@/server/auth/rbac";
import { getProfile } from "@/server/profile/repo";
import { PageHeader, Panel, EmptyState } from "@/components/page";
import { formatDate, formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { CONSENT_LABELS, CV_STATUS_LABELS } from "@/server/admin/constants";
import { DSR_LABELS, DSR_STATUS_LABELS } from "@/server/privacy/dsr";
import { InfoRow, TagChip, ToneBadge } from "../../_components/ui";
import { CandidateActions } from "./candidate-actions";
import { userMcpSummary } from "@/server/mcp/admin-queries";
import { McpPanel } from "./mcp-panel";
import { getJobInterestSummary } from "@/server/candidates/interest";
import { InterestPanel } from "./interest-panel";
import { ROLE_INFO, grantableRoles, pendingGrants } from "@/lib/account-role";
import { PROGRAM_STATUS } from "@/lib/collaborator";
import { EMPLOYER_STATUS_LABELS, EMPLOYER_STATUS_TONES } from "@/lib/employer-verify";
import { PendingRoleGrant } from "./role-grant-dialog";
import { checkRoleReset } from "@/server/account/role-reset";
import { IdentityPanel, type IdentitySummary } from "./identity-panel";

export const metadata = { title: "Chi tiết người dùng" };
export const dynamic = "force-dynamic";

export default async function CandidateDetail({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requireAdmin("candidates.view");
  const { id } = await params;
  const user = await db.user.findUnique({
    where: { id },
    include: {
      admin: true,
      tags: { include: { tag: true } },
      profile: { include: { schools: { include: { school: true } } } },
      acquisition: true,
    },
  });
  if (!user || user.status === "DELETED") notFound();
  const role = viewer.admin.role;
  const showPii = can(role, "candidates.viewPii");

  const canMcp = can(role, "mcp.view");
  // Danh tính cộng tác viên (CCCD): chỉ Chủ sở hữu; trang chỉ lấy trạng thái, KHÔNG lấy họ tên hay số
  const canViewId = can(role, "identity.view");
  const identityRow = canViewId
    ? await db.collaboratorIdentity.findUnique({
        where: { userId: id },
        select: { status: true, submittedAt: true, checkedAt: true, idHash: true },
      })
    : null;
  const identity: IdentitySummary | null = identityRow
    ? {
        status: identityRow.status,
        submittedAt: formatDateTime(identityRow.submittedAt),
        checkedAt: identityRow.checkedAt ? formatDateTime(identityRow.checkedAt) : null,
        sameId: await db.collaboratorIdentity.count({
          where: { idHash: identityRow.idHash, userId: { not: id } },
        }),
      }
    : null;
  const [profile, cvs, consents, messages, requests, logs, allTags, mcp, interest, roleReset, employers, program] =
    await Promise.all([
      showPii ? getProfile(id) : Promise.resolve(null),
      db.cvDocument.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { template: { select: { name: true } } },
      }),
      db.consentRecord.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.messageLog.findMany({ where: { userId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
      db.dataSubjectRequest.findMany({ where: { userId: id }, orderBy: { receivedAt: "desc" } }),
      db.auditLog.findMany({ where: { targetId: id }, orderBy: { createdAt: "desc" }, take: 30 }),
      db.tag.findMany({ orderBy: { name: "asc" } }),
      canMcp ? userMcpSummary(id, { showPii }) : Promise.resolve(null),
      // Nhu cầu tìm việc = dữ liệu hành vi từ Kết nối AI → chỉ admin có quyền mcp.view
      canMcp ? getJobInterestSummary(id) : Promise.resolve(null),
      checkRoleReset(id),
      can(role, "jobs.view")
        ? db.employer.findMany({
            where: { ownerId: id, managed: false },
            orderBy: { createdAt: "asc" },
            select: { id: true, name: true, verifyStatus: true, _count: { select: { postings: true } } },
          })
        : Promise.resolve([]),
      can(role, "referrals.view")
        ? db.collaborator.findUnique({
            where: { userId: id },
            select: {
              status: true,
              createdAt: true,
              _count: { select: { referrals: { where: { revokedAt: null } } } },
              user: { select: { _count: { select: { placements: true } } } },
            },
          })
        : Promise.resolve(null),
    ]);
  // Chỉ để hiện thao tác "Đưa ra khỏi kho ứng viên" (khi người dùng yêu cầu qua kênh hỗ trợ)
  const inPool = (await db.talentPoolEntry.count({ where: { userId: id } })) > 0;
  // Phần hồ sơ xin việc và CV chỉ có nghĩa với ứng viên, hoặc tài khoản từng nhập hồ sơ / tạo CV
  const isCandidate = roleReset.roles.includes("CANDIDATE");
  const showProfile = isCandidate || user.profile !== null;
  const showCvs = isCandidate || cvs.length > 0;
  const showInterest = interest && (isCandidate || interest.total > 0 || interest.jobSeekingAt || interest.optOutAt);

  const accountEmail = decryptOptional(user.emailEnc) ?? "";
  const name = decryptOptional(user.profile?.fullNameEnc) ?? decryptOptional(user.nameEnc) ?? "(chưa có tên)";
  const workEmail = decryptOptional(user.profile?.workEmailEnc);
  const phone = decryptOptional(user.profile?.phoneEnc);
  const show = (v: string | null | undefined, mask: (s: string) => string) => (v ? (showPii ? v : mask(v)) : "-");

  return (
    <>
      <PageHeader
        title={name}
        description={`Đăng ký ${formatDate(user.createdAt)} · đăng nhập gần nhất ${user.lastLoginAt ? formatRelative(user.lastLoginAt) : "chưa có"}`}
        more={
          <CandidateActions
            userId={user.id}
            name={name}
            locked={user.status === "LOCKED"}
            tags={allTags}
            current={user.tags.map((t) => t.tagId)}
            perms={{ edit: can(role, "candidates.edit"), del: can(role, "candidates.delete") }}
            roleReset={roleReset}
            grantable={grantableRoles(roleReset.roles, user.grantedRoles)}
            inPool={inPool}
          />
        }
      >
        <div className="flex flex-wrap gap-1.5 pt-1">
          {user.status === "LOCKED" ? (
            <ToneBadge tone="danger">Đã khoá</ToneBadge>
          ) : (
            <ToneBadge tone="success">Hoạt động</ToneBadge>
          )}
          {roleReset.roles.map((r) => (
            <ToneBadge key={r} tone="brand">
              {ROLE_INFO[r].label}
            </ToneBadge>
          ))}
          {user.admin ? <ToneBadge tone="info">Quản trị viên · {ROLE_LABELS[user.admin.role]}</ToneBadge> : null}
          {interest?.seeking ? <ToneBadge tone="success">Đang tìm việc</ToneBadge> : null}
          {user.profile?.isComplete ? (
            <ToneBadge>Hồ sơ {user.profile.completeness}%</ToneBadge>
          ) : isCandidate ? (
            <ToneBadge tone="warning">Chưa có hồ sơ</ToneBadge>
          ) : null}
          {user.tags.map((t) => (
            <TagChip key={t.tagId} name={t.tag.name} color={t.tag.color} />
          ))}
        </div>
      </PageHeader>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Liên hệ & tài khoản">
            <dl className="divide-y">
              <InfoRow label="Email đăng nhập">{show(accountEmail, maskEmail)}</InfoRow>
              <InfoRow label="Email công việc">{show(workEmail, maskEmail)}</InfoRow>
              <InfoRow label="Số điện thoại">
                <span className="font-mono">{show(phone, maskPhone)}</span>
              </InfoRow>
              <InfoRow label="Tỉnh/thành">{user.profile?.city || "-"}</InfoRow>
              <InfoRow label="Nhận tin">
                <span className="flex gap-1.5">
                  <ToneBadge tone={user.marketingEmail ? "success" : "neutral"}>
                    Email: {user.marketingEmail ? "Đồng ý" : "Không"}
                  </ToneBadge>
                  <ToneBadge tone={user.marketingZns ? "success" : "neutral"}>
                    ZNS: {user.marketingZns ? "Đồng ý" : "Không"}
                  </ToneBadge>
                </span>
              </InfoRow>
              <InfoRow label="Vai trò">
                <span className="flex flex-wrap items-center gap-1.5">
                  {roleReset.roles.length ? roleReset.roles.map((r) => ROLE_INFO[r].label).join(", ") : "Chưa chọn"}
                  {pendingGrants(roleReset.roles, user.grantedRoles).map((r) => (
                    <PendingRoleGrant key={r} userId={user.id} role={r} canEdit={can(role, "candidates.edit")} />
                  ))}
                </span>
              </InfoRow>
              <InfoRow label="Mã tài khoản">
                <span className="font-mono text-xs">{user.id}</span>
              </InfoRow>
            </dl>
          </Panel>

          {employers.length ? (
            <Panel
              title="Doanh nghiệp"
              description="Hồ sơ doanh nghiệp tài khoản này quản lý."
              bodyClassName="p-0 md:p-0"
            >
              <ul className="divide-y">
                {employers.map((e) => (
                  <li
                    key={e.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm md:px-6"
                  >
                    <span className="flex min-w-0 flex-col">
                      <Link
                        prefetch={false}
                        href={`/admin/doanh-nghiep?status=${e.verifyStatus}&mo=${e.id}`}
                        className="font-medium break-words hover:text-primary"
                      >
                        {e.name}
                      </Link>
                      <span className="text-xs text-muted-foreground">
                        {formatNumber(e._count.postings)} tin tuyển dụng
                      </span>
                    </span>
                    <ToneBadge tone={EMPLOYER_STATUS_TONES[e.verifyStatus]}>
                      {EMPLOYER_STATUS_LABELS[e.verifyStatus]}
                    </ToneBadge>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {program ? (
            <Panel
              title="Chương trình cộng tác viên"
              actions={
                <Link href="/admin/cong-tac-vien" className="text-sm font-semibold text-primary">
                  Mở trang Cộng tác viên
                </Link>
              }
            >
              <dl className="divide-y">
                <InfoRow label="Tình trạng">
                  <ToneBadge tone={PROGRAM_STATUS[program.status].tone}>
                    {PROGRAM_STATUS[program.status].label}
                  </ToneBadge>
                </InfoRow>
                <InfoRow label="Đăng ký chương trình">{formatDate(program.createdAt)}</InfoRow>
                <InfoRow label="Hồ sơ giới thiệu">{formatNumber(program._count.referrals)}</InfoRow>
                <InfoRow label="Đã đi làm">{formatNumber(program.user._count.placements)}</InfoRow>
              </dl>
            </Panel>
          ) : null}

          {!showProfile ? null : showPii ? (
            profile ? (
              <Panel title="Hồ sơ" description={`Cập nhật ${formatRelative(profile.updatedAt)}`}>
                <dl className="divide-y">
                  <InfoRow label="Chức danh mục tiêu">{profile.targetTitle}</InfoRow>
                  <InfoRow label="Lĩnh vực">
                    <span className="flex flex-wrap gap-1">
                      {profile.fields.map((f) => (
                        <ToneBadge key={f.id}>{f.name}</ToneBadge>
                      ))}
                    </span>
                  </InfoRow>
                  <InfoRow label="Năm sinh">{profile.birthYear ?? "-"}</InfoRow>
                  <InfoRow label="Liên kết">
                    {[profile.links.linkedin, profile.links.portfolio, profile.links.github].filter(Boolean).length ? (
                      <span className="flex flex-col gap-1">
                        {[profile.links.linkedin, profile.links.portfolio, profile.links.github]
                          .filter(Boolean)
                          .map((l) => (
                            <a
                              key={l}
                              href={l}
                              target="_blank"
                              rel="noreferrer noopener"
                              className="truncate text-primary"
                            >
                              {l}
                            </a>
                          ))}
                      </span>
                    ) : (
                      "-"
                    )}
                  </InfoRow>
                </dl>
                <Section title="Học vấn">
                  {profile.education.map((e, i) => (
                    <Item
                      key={i}
                      title={e.schoolName}
                      meta={[e.startYear, e.endYear].filter(Boolean).join(" - ")}
                      sub={[e.degree, e.major, e.gpa && `GPA ${e.gpa}`].filter(Boolean).join(" · ")}
                      body={e.honors ? [e.honors] : []}
                    />
                  ))}
                </Section>
                <Section title="Kinh nghiệm">
                  {profile.experience.map((e, i) => (
                    <Item
                      key={i}
                      title={`${e.title} · ${e.company}`}
                      meta={`${e.startDate} - ${e.isCurrent ? "nay" : e.endDate || "?"}`}
                      sub={e.skills.join(", ")}
                      body={e.bullets}
                    />
                  ))}
                </Section>
                <Section title="Dự án">
                  {profile.projects.map((p, i) => (
                    <Item key={i} title={p.name} meta={p.role} sub={p.skills.join(", ")} body={p.bullets} />
                  ))}
                </Section>
                <Section title="Kỹ năng · Ngoại ngữ · Chứng chỉ">
                  {profile.skills.length || profile.languages.length || profile.certificates.length ? (
                    <div className="flex flex-wrap gap-1.5">
                      {profile.skills.map((s) => (
                        <ToneBadge key={s.name}>{s.name}</ToneBadge>
                      ))}
                      {profile.languages.map((l) => (
                        <ToneBadge key={l.name} tone="info">
                          {l.name}
                          {l.level ? ` · ${l.level}` : ""}
                        </ToneBadge>
                      ))}
                      {profile.certificates.map((c) => (
                        <ToneBadge key={c.name} tone="brand">
                          {c.name}
                          {c.year ? ` · ${c.year}` : ""}
                        </ToneBadge>
                      ))}
                    </div>
                  ) : null}
                </Section>
                <Section title="Hoạt động">
                  {profile.activities.map((a, i) => (
                    <Item key={i} title={a.name} meta={a.role} body={a.bullets} />
                  ))}
                </Section>
              </Panel>
            ) : (
              <Panel title="Hồ sơ">
                <EmptyState
                  title="Ứng viên chưa nhập hồ sơ"
                  description="Hồ sơ sẽ xuất hiện sau khi ứng viên hoàn thiện ở lần tạo CV đầu tiên."
                />
              </Panel>
            )
          ) : (
            <Panel title="Hồ sơ">
              <p className="text-sm text-muted-foreground">
                Vai trò của bạn không được xem hồ sơ chi tiết của người dùng.
              </p>
            </Panel>
          )}

          {identity ? <IdentityPanel userId={id} data={identity} /> : null}

          <Panel title="Nguồn đăng ký" description="Lần chạm đầu tiên trước khi đăng ký.">
            {user.acquisition ? (
              <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                {[
                  ["Kênh", channelLabel(user.acquisition.channel)],
                  ["Nguồn", user.acquisition.utmSource ?? user.acquisition.referrerHost ?? "(trực tiếp)"],
                  ["Phương tiện", user.acquisition.utmMedium ?? "-"],
                  ["Chiến dịch", user.acquisition.utmCampaign ?? "-"],
                  ["Nội dung", user.acquisition.utmContent ?? "-"],
                  ["Từ khoá", user.acquisition.utmTerm ?? "-"],
                  ["Mã click", user.acquisition.clickIdType ?? "-"],
                  ["Trang đích", user.acquisition.landingPath ?? "-"],
                  [
                    "Lần đầu truy cập",
                    user.acquisition.firstSeenAt ? formatDateTime(user.acquisition.firstSeenAt) : "-",
                  ],
                ].map(([k, v]) => (
                  <div key={k} className="flex min-w-0 flex-col gap-0.5">
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="truncate font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Không có dữ liệu nguồn (đăng ký trước khi bật theo dõi hoặc truy cập trực tiếp).
              </p>
            )}
          </Panel>

          {showCvs ? (
            <Panel title="CV đã tạo" description={`${cvs.length} CV`} bodyClassName="p-0 md:p-0">
              {cvs.length ? (
                <ul className="divide-y">
                  {cvs.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm md:px-6"
                    >
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate font-medium">{c.title}</span>
                        <span className="text-xs text-muted-foreground">
                          {c.template?.name ?? "Chưa chọn mẫu"} · {formatDateTime(c.createdAt)}
                        </span>
                      </span>
                      <span className="flex items-center gap-2">
                        {c.matchScore !== null ? <ToneBadge tone="brand">Khớp {c.matchScore}%</ToneBadge> : null}
                        <ToneBadge
                          tone={c.status === "READY" ? "success" : c.status === "FAILED" ? "danger" : "warning"}
                        >
                          {CV_STATUS_LABELS[c.status] ?? c.status}
                        </ToneBadge>
                        {c.status === "READY" && showPii && can(role, "cv.view") ? (
                          <a
                            href={`/api/cv/${c.id}/pdf?xem=1`}
                            target="_blank"
                            rel="noopener"
                            className="text-xs font-semibold text-primary underline-offset-4 hover:underline"
                          >
                            Xem PDF
                          </a>
                        ) : null}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Chưa tạo CV nào" />
              )}
            </Panel>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          {showInterest ? (
            <InterestPanel userId={user.id} data={interest} canEdit={can(role, "candidates.edit")} />
          ) : null}

          {mcp ? (
            <McpPanel userId={user.id} data={mcp} perms={{ view: canMcp, manage: can(role, "mcp.manage") }} />
          ) : null}

          <Panel title="Lịch sử đồng ý" description="Bằng chứng đồng ý theo NĐ 356/2025." bodyClassName="p-0 md:p-0">
            {consents.length ? (
              <ul className="divide-y">
                {consents.map((c) => (
                  <li key={c.id} className="flex flex-col gap-1 px-5 py-3 text-sm md:px-6">
                    <span className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium">{CONSENT_LABELS[c.type] ?? c.type}</span>
                      <ToneBadge tone={c.granted ? "success" : "neutral"}>
                        {c.granted ? "Đồng ý" : "Từ chối / rút"}
                      </ToneBadge>
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(c.createdAt)}
                      {c.documentVersion ? ` · phiên bản ${c.documentVersion}` : ""}
                      {showPii && c.ip ? ` · IP ${c.ip}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Chưa có bản ghi đồng ý" />
            )}
          </Panel>

          <Panel title="Yêu cầu dữ liệu" bodyClassName="p-0 md:p-0">
            {requests.length ? (
              <ul className="divide-y">
                {requests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm md:px-6">
                    <Link
                      prefetch={false}
                      href={`/admin/yeu-cau-du-lieu?id=${r.id}`}
                      className="font-medium hover:text-primary"
                    >
                      {DSR_LABELS[r.type]}
                    </Link>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {formatDate(r.receivedAt)}
                      <ToneBadge
                        tone={r.status === "COMPLETED" ? "success" : r.status === "REJECTED" ? "neutral" : "warning"}
                      >
                        {DSR_STATUS_LABELS[r.status]}
                      </ToneBadge>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Không có yêu cầu" />
            )}
          </Panel>

          <Panel title="Tin đã gửi" bodyClassName="p-0 md:p-0">
            {messages.length ? (
              <ul className="divide-y">
                {messages.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-2 px-5 py-3 text-sm md:px-6">
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">
                        {m.channel === "EMAIL" ? "Email" : "ZNS"} ·{" "}
                        {m.templateKey ?? (m.campaignId ? "Chiến dịch" : "Tin")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {m.purpose === "MARKETING" ? "Marketing" : "Giao dịch"} · {formatDateTime(m.createdAt)}
                      </span>
                    </span>
                    <ToneBadge tone={m.status === "failed" ? "danger" : m.status === "skipped" ? "neutral" : "success"}>
                      {m.status}
                    </ToneBadge>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Chưa gửi tin nào" />
            )}
          </Panel>

          <Panel title="Nhật ký liên quan" bodyClassName="p-0 md:p-0">
            {logs.length ? (
              <ul className="divide-y">
                {logs.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm md:px-6">
                    {auditActionLabel(l.action) ? (
                      <span title={l.action}>{auditActionLabel(l.action)}</span>
                    ) : (
                      <span className="font-mono text-xs">{l.action}</span>
                    )}
                    <span className="text-xs text-muted-foreground">{formatDateTime(l.createdAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="Chưa có nhật ký" />
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children ? [children] : [];
  return (
    <section className="mt-5 flex flex-col gap-3 border-t pt-5">
      <h3 className="text-sm font-semibold">{title}</h3>
      {items.length ? (
        <div className="flex flex-col gap-4">{children}</div>
      ) : (
        <p className="text-sm text-muted-foreground">Chưa có</p>
      )}
    </section>
  );
}

function Item({ title, meta, sub, body = [] }: { title: string; meta?: string | null; sub?: string; body?: string[] }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{title}</span>
        {meta ? <span className="font-mono text-xs text-muted-foreground">{meta}</span> : null}
      </div>
      {sub ? <span className="text-xs text-muted-foreground">{sub}</span> : null}
      {body.length ? (
        <ul className="list-disc pl-5 text-foreground/85">
          {body.map((b, i) => (
            <li key={i}>{b}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
