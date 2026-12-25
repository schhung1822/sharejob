import Link from "next/link";
import {
  AiNetworkIcon,
  ArrowRight01Icon,
  Briefcase01Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Edit02Icon,
  File01Icon,
  Mail01Icon,
  Mortarboard01Icon,
  Notification01Icon,
  SecurityCheckIcon,
  SmartPhone01Icon,
  SparklesIcon,
  Location01Icon,
  Link01Icon,
} from "@hugeicons/core-free-icons";
import type { CvStatus, ConsentType } from "@prisma/client";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { EmptyState, KpiCard, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Icon } from "@/components/icon";
import { SignOutButton } from "./sign-out-button";
import { BasicAccount } from "./basic-account";
import { PhonePanel } from "./phone-panel";
import { RolesPanel } from "./roles-panel";
import { requireUser } from "@/server/auth/session";
import { getProfile } from "@/server/profile/repo";
import { getSetting } from "@/server/settings";
import { db } from "@/lib/db";
import { formatDate, formatDateTime, formatNumber, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata = { title: "Tài khoản của tôi" };
export const dynamic = "force-dynamic";

const CV_STATUS: Record<CvStatus, { label: string; tone: "success" | "warning" | "danger" | "muted" }> = {
  PENDING: { label: "Đang chờ", tone: "muted" },
  ANALYZING: { label: "Đang phân tích", tone: "warning" },
  WAITING_TEMPLATE: { label: "Chờ chọn mẫu", tone: "warning" },
  BUILDING: { label: "Đang tạo", tone: "warning" },
  READY: { label: "Sẵn sàng", tone: "success" },
  FAILED: { label: "Lỗi", tone: "danger" },
};

const CONSENT_LABEL: Record<ConsentType, string> = {
  TERMS: "Điều khoản dịch vụ",
  PRIVACY: "Chính sách bảo mật",
  AGE_16: "Xác nhận đủ 16 tuổi",
  AGE_18: "Xác nhận đủ 18 tuổi (cộng tác viên)",
  SURVEY_RESPONSE: "Lưu câu trả lời khảo sát",
  MARKETING_EMAIL: "Nhận email giới thiệu",
  MARKETING_ZNS: "Nhận tin Zalo (ZNS)",
  PHONE_VERIFICATION: "Xác minh số điện thoại",
  MARKETING_PERSONALIZED: "Gợi ý tin theo nhu cầu tìm việc",
  JOB_POSTING_PUBLIC: "Hiển thị công khai tin tuyển dụng",
  COMPANY_PAGE_PUBLIC: "Hiển thị công khai trang giới thiệu công ty",
  APPLICATION_SHARE: "Chia sẻ CV khi ứng tuyển",
  APPLICATION_RECEIVER: "Cam kết xử lý hồ sơ ứng viên",
  EMPLOYER_COMMITMENT: "Cam kết của doanh nghiệp khi xác minh",
  HOUSEHOLD_ID: "Lưu số CCCD của chủ hộ kinh doanh",
  COLLABORATOR_ID: "Lưu họ tên và số CCCD của cộng tác viên",
  COLLABORATOR_PAYEE: "Lưu tài khoản ngân hàng nhận hoa hồng",
  COLLABORATOR_PROGRAM: "Tham gia chương trình cộng tác viên",
  REFERRAL_SHARE: "Cho người giới thiệu theo dõi trạng thái hồ sơ",
  REFERRAL_SERVICE: "Đề nghị sharejob.vn tuyển hộ và đồng ý mức phí",
  SERVICE_ORDER: "Đặt đơn tuyển dụng khu công nghiệp",
};

function StatusBadge({ status }: { status: CvStatus }) {
  const s = CV_STATUS[status];
  return (
    <Badge
      variant="secondary"
      className={cn(
        "h-6 px-2.5",
        s.tone === "success" && "bg-success/15 text-success-foreground",
        s.tone === "warning" && "bg-warning/15 text-warning-foreground",
        s.tone === "danger" && "bg-destructive/10 text-destructive",
      )}
    >
      {s.label}
    </Badge>
  );
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.length > 1 ? parts[parts.length - 2][0] + parts[parts.length - 1][0] : name.slice(0, 2)).toUpperCase();
}

function InfoRow({
  icon,
  label,
  children,
}: {
  icon: Parameters<typeof Icon>[0]["icon"];
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon icon={icon} />
      </span>
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="truncate text-sm font-medium">{children}</span>
      </div>
    </div>
  );
}

export default async function AccountPage() {
  const viewer = await requireUser();
  if (!viewer.admin && !viewer.roles.includes("CANDIDATE")) return <BasicAccount viewer={viewer} />;
  const weekAgo = new Date(Date.now() - 7 * 86400_000);
  const [profile, user, cvs, cvTotal, cvWeek, avgMatch, consents, mcp, mcpKeys] = await Promise.all([
    getProfile(viewer.id),
    db.user.findUniqueOrThrow({
      where: { id: viewer.id },
      select: { createdAt: true, lastLoginAt: true, marketingEmail: true, marketingZns: true },
    }),
    db.cvDocument.findMany({
      where: { userId: viewer.id },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: {
        id: true,
        title: true,
        status: true,
        matchScore: true,
        createdAt: true,
        template: { select: { name: true, previewAccent: true } },
        jd: { select: { title: true } },
      },
    }),
    db.cvDocument.count({ where: { userId: viewer.id } }),
    db.cvDocument.count({ where: { userId: viewer.id, createdAt: { gte: weekAgo } } }),
    db.cvDocument.aggregate({ where: { userId: viewer.id, status: "READY" }, _avg: { matchScore: true } }),
    db.consentRecord.findMany({
      // Đồng ý chia sẻ CV theo từng hồ sơ xem ở Quyền dữ liệu và Việc đã ứng tuyển, không đưa vào tóm tắt này
      where: { userId: viewer.id, type: { not: "APPLICATION_SHARE" } },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, type: true, granted: true, documentVersion: true, createdAt: true },
    }),
    getSetting("mcp"),
    db.mcpKey.count({
      where: { userId: viewer.id, status: "ACTIVE", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
    }),
  ]);

  const displayName = profile?.fullName || viewer.name || viewer.email;
  const avatar = profile?.avatar || viewer.imageUrl;
  const completeness = profile?.completeness ?? 0;
  const latestJob = profile?.experience?.[0];

  return (
    <>
      <PageHeader
        title="Tài khoản của tôi"
        description="Thông tin hồ sơ, CV đã tạo và cài đặt riêng tư của bạn."
        action={
          <PrimaryLink href="/app/tao-cv" icon={SparklesIcon}>
            Tạo CV mới
          </PrimaryLink>
        }
      />

      {/* Thẻ hồ sơ */}
      <section className="flex flex-col gap-6 rounded-2xl border bg-card p-5 md:flex-row md:items-center md:p-6">
        <Avatar className="size-20 shrink-0 ring-4 ring-background">
          {avatar ? <AvatarImage src={avatar} alt="" referrerPolicy="no-referrer" className="object-cover" /> : null}
          <AvatarFallback className="bg-primary/10 text-xl font-semibold text-primary">
            {initials(displayName)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="truncate text-xl font-semibold tracking-tight">{displayName}</h2>
            <p className="text-sm text-muted-foreground">
              {profile?.targetTitle || "Chưa có chức danh mục tiêu"}
              {profile?.city ? ` · ${profile.city}` : ""}
            </p>
          </div>
          {profile?.fields?.length ? (
            <div className="flex flex-wrap gap-1.5">
              {profile.fields.map((f) => (
                <Badge key={f.id} variant="secondary" className="h-6 px-2.5">
                  {f.name}
                </Badge>
              ))}
            </div>
          ) : null}
          <div className="flex max-w-md flex-col gap-1.5 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-muted-foreground">Hồ sơ hoàn thiện</span>
              <span className="font-mono font-semibold tabular">{completeness}%</span>
            </div>
            <Progress value={completeness} className="h-2" />
          </div>
        </div>
        <Button asChild variant="outline" size="lg" className="self-start md:self-center">
          <Link href="/app/ho-so">
            <Icon icon={Edit02Icon} /> Sửa hồ sơ
          </Link>
        </Button>
      </section>

      {!profile?.isComplete ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 sm:flex-row sm:items-center">
          <p className="flex-1 text-sm text-warning-foreground">
            Bạn chưa hoàn tất hồ sơ. Nhập hồ sơ một lần để hệ thống tự điền vào mọi CV sau này.
          </p>
          <Button asChild variant="brand" size="lg">
            <Link href="/app/ho-so?lan-dau=1">Hoàn tất hồ sơ</Link>
          </Button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
        <KpiCard label="CV đã tạo" value={formatNumber(cvTotal)} hint={`${formatNumber(cvWeek)} CV trong 7 ngày`} />
        <KpiCard
          label="Độ khớp JD trung bình"
          value={avgMatch._avg.matchScore != null ? `${Math.round(avgMatch._avg.matchScore)}%` : "-"}
          hint="Tính trên các CV đã sẵn sàng"
        />
        <KpiCard
          label="Kinh nghiệm"
          value={formatNumber(profile?.experience?.length ?? 0)}
          hint={latestJob ? `Gần nhất: ${latestJob.title}` : "Chưa thêm kinh nghiệm"}
        />
        <KpiCard
          label="Kỹ năng"
          value={formatNumber(profile?.skills?.length ?? 0)}
          hint={(profile?.skills?.length ?? 0) < 3 ? "Nên có ít nhất 3 kỹ năng" : "Đủ để so khớp JD"}
          tone={(profile?.skills?.length ?? 0) < 3 ? "warning" : "default"}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel
            title="CV đã tạo"
            description={
              cvTotal > cvs.length
                ? `${formatNumber(cvs.length)} CV gần nhất · tổng ${formatNumber(cvTotal)}`
                : undefined
            }
            actions={
              cvTotal ? (
                <Button asChild variant="ghost" size="sm">
                  <Link href="/app/cv">
                    Xem tất cả <Icon icon={ArrowRight01Icon} />
                  </Link>
                </Button>
              ) : null
            }
            bodyClassName="p-2 md:p-3"
          >
            {cvs.length ? (
              <ul className="flex flex-col">
                {cvs.map((cv) => (
                  <li key={cv.id}>
                    <Link
                      prefetch={false}
                      href={`/app/cv/${cv.id}`}
                      className="flex items-center gap-3 rounded-xl p-3 transition-colors hover:bg-muted/60"
                    >
                      <span
                        aria-hidden
                        className="flex h-12 w-9 shrink-0 flex-col gap-1 rounded-md border bg-white p-1.5"
                      >
                        <span
                          className="h-1.5 rounded-sm"
                          style={{ background: cv.template?.previewAccent ?? "#1e3a8a" }}
                        />
                        <span className="h-0.5 rounded-sm bg-neutral-200" />
                        <span className="h-0.5 rounded-sm bg-neutral-200" />
                        <span className="h-0.5 w-2/3 rounded-sm bg-neutral-200" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-semibold">{cv.jd.title || cv.title}</span>
                        <span className="truncate text-xs text-muted-foreground">
                          {cv.template?.name ?? "Chưa chọn mẫu"} · {formatRelative(cv.createdAt)}
                        </span>
                      </span>
                      {cv.matchScore != null && cv.status === "READY" ? (
                        <span className="hidden font-mono text-sm font-semibold tabular sm:block">
                          {cv.matchScore}%
                        </span>
                      ) : null}
                      <StatusBadge status={cv.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={File01Icon}
                title="Bạn chưa tạo CV nào"
                description="Dán JD của vị trí bạn muốn ứng tuyển để tạo CV đầu tiên."
                action={<PrimaryLink href="/app/tao-cv">Tạo CV đầu tiên</PrimaryLink>}
              />
            )}
          </Panel>

          <Panel
            title="Học vấn & kinh nghiệm"
            actions={
              <Button asChild variant="ghost" size="sm">
                <Link href="/app/ho-so">
                  Sửa <Icon icon={Edit02Icon} />
                </Link>
              </Button>
            }
          >
            {profile && (profile.education.length || profile.experience.length) ? (
              <div className="grid gap-6 md:grid-cols-2">
                <div className="flex flex-col gap-3">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Icon icon={Mortarboard01Icon} /> Học vấn
                  </p>
                  <ul className="flex flex-col gap-3 border-l pl-4">
                    {profile.education.map((e, i) => (
                      <li key={i} className="flex flex-col">
                        <span className="text-sm font-medium">{e.schoolName}</span>
                        <span className="text-xs text-muted-foreground">
                          {[e.degree, e.major].filter(Boolean).join(" · ") || "Chưa có chuyên ngành"}
                          {e.startYear || e.endYear ? ` · ${e.startYear ?? "?"} - ${e.endYear ?? "nay"}` : ""}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex flex-col gap-3">
                  <p className="flex items-center gap-2 text-sm font-semibold">
                    <Icon icon={Briefcase01Icon} /> Kinh nghiệm
                  </p>
                  {profile.experience.length ? (
                    <ul className="flex flex-col gap-3 border-l pl-4">
                      {profile.experience.slice(0, 4).map((x, i) => (
                        <li key={i} className="flex flex-col">
                          <span className="text-sm font-medium">{x.title}</span>
                          <span className="text-xs text-muted-foreground">
                            {x.company} · {x.startDate} - {x.isCurrent || !x.endDate ? "nay" : x.endDate}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">Chưa thêm kinh nghiệm làm việc.</p>
                  )}
                </div>
              </div>
            ) : (
              <EmptyState
                icon={Mortarboard01Icon}
                title="Chưa có học vấn và kinh nghiệm"
                description="Thêm vào hồ sơ để hệ thống so khớp với JD."
                action={
                  <Button asChild variant="outline" size="lg">
                    <Link href="/app/ho-so">Cập nhật hồ sơ</Link>
                  </Button>
                }
              />
            )}
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="Thông tin liên hệ" bodyClassName="px-5 pb-4 pt-2 md:px-6">
            <div className="flex flex-col divide-y">
              <InfoRow icon={Mail01Icon} label="Email công việc (trên CV)">
                {profile?.workEmail || "Chưa nhập"}
              </InfoRow>
              <InfoRow icon={SmartPhone01Icon} label="Số điện thoại">
                {profile?.phone || "Chưa nhập"}
              </InfoRow>
              <InfoRow icon={Location01Icon} label="Tỉnh/thành">
                {profile?.city || "Chưa nhập"}
              </InfoRow>
              {profile?.links?.linkedin || profile?.links?.portfolio ? (
                <InfoRow icon={Link01Icon} label="Liên kết">
                  {profile.links.linkedin || profile.links.portfolio}
                </InfoRow>
              ) : null}
            </div>
          </Panel>

          <Panel title="Tài khoản" bodyClassName="px-5 pb-5 pt-2 md:px-6">
            <div className="flex flex-col divide-y">
              <InfoRow icon={CheckmarkCircle02Icon} label="Đăng nhập bằng Google">
                {viewer.email}
              </InfoRow>
              <InfoRow icon={Calendar03Icon} label="Tham gia">
                {formatDate(user.createdAt)}
                {user.lastLoginAt ? ` · đăng nhập ${formatRelative(user.lastLoginAt)}` : ""}
              </InfoRow>
            </div>
            <div className="mt-3">
              <SignOutButton />
            </div>
          </Panel>

          <RolesPanel roles={viewer.roles} pending={viewer.pendingRoles} isAdmin={Boolean(viewer.admin)} />

          <PhonePanel viewer={viewer} />

          {mcp.enabled ? (
            <Panel
              title="Kết nối AI"
              actions={
                <Button asChild variant="ghost" size="sm">
                  <Link href="/app/ket-noi-ai">
                    {mcpKeys ? "Quản lý" : "Thiết lập"} <Icon icon={ArrowRight01Icon} />
                  </Link>
                </Button>
              }
            >
              <p className="flex items-start gap-2 text-sm text-muted-foreground">
                <Icon icon={AiNetworkIcon} className="mt-0.5 text-primary" />
                {mcpKeys
                  ? "Bạn đã có khoá MCP. Dùng Claude, ChatGPT, Gemini... để sửa CV với tri thức tuyển dụng."
                  : "Dùng Claude, ChatGPT, Gemini... của riêng bạn để sửa CV với tri thức tuyển dụng của chúng tôi."}
              </p>
            </Panel>
          ) : null}

          <Panel
            title="Thông báo"
            actions={
              <Button asChild variant="ghost" size="sm">
                <Link href="/app/thong-bao">
                  Cài đặt <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            }
          >
            <ul className="flex flex-col gap-3 text-sm">
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Icon icon={Mail01Icon} className="text-muted-foreground" /> Email giới thiệu
                </span>
                <Badge variant={user.marketingEmail ? "default" : "secondary"} className="h-6 px-2.5">
                  {user.marketingEmail ? "Đang nhận" : "Đã tắt"}
                </Badge>
              </li>
              <li className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2">
                  <Icon icon={Notification01Icon} className="text-muted-foreground" /> Tin Zalo (ZNS)
                </span>
                <Badge variant={user.marketingZns ? "default" : "secondary"} className="h-6 px-2.5">
                  {user.marketingZns ? "Đang nhận" : "Đã tắt"}
                </Badge>
              </li>
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Tin giao dịch như &ldquo;CV đã sẵn sàng&rdquo; luôn được gửi.
            </p>
          </Panel>

          <Panel
            title="Quyền riêng tư"
            actions={
              <Button asChild variant="ghost" size="sm">
                <Link href="/app/quyen-du-lieu">
                  Quản lý <Icon icon={ArrowRight01Icon} />
                </Link>
              </Button>
            }
          >
            <p className="mb-3 flex items-start gap-2 text-sm text-muted-foreground">
              <Icon icon={SecurityCheckIcon} className="mt-0.5 text-success-foreground" />
              Dữ liệu hồ sơ được mã hoá và không bao giờ gửi tới AI.
            </p>
            {consents.length ? (
              <ul className="flex flex-col gap-2 text-sm">
                {consents.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {CONSENT_LABEL[c.type]}
                      {c.documentVersion ? (
                        <span className="text-muted-foreground"> · v{c.documentVersion}</span>
                      ) : null}
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      <span className={c.granted ? "text-success-foreground" : "text-muted-foreground"}>
                        {c.granted ? "Đồng ý" : "Từ chối"}
                      </span>
                      <time dateTime={c.createdAt.toISOString()} title={formatDateTime(c.createdAt)}>
                        {formatDate(c.createdAt)}
                      </time>
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
          </Panel>
        </div>
      </div>
    </>
  );
}
