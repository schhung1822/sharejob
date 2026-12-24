import Link from "next/link";
import {
  Alert02Icon,
  ArrowRight01Icon,
  BookEditIcon,
  Briefcase01Icon,
  CheckmarkCircle02Icon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { db } from "@/lib/db";
import { requireAdmin } from "@/server/auth/session";
import { can, type Permission } from "@/server/auth/rbac";
import { EmptyState, KpiCard, KpiGrid, PageHeader, Panel, PrimaryLink } from "@/components/page";
import { Icon } from "@/components/icon";
import {
  addDays,
  formatCurrency,
  formatNumber,
  formatPercent,
  formatRelative,
  startOfVnDay,
  toDateInputValue as vnDay,
} from "@/lib/format";
import { OPEN_DSR } from "@/server/privacy/dsr";
import { getSetting } from "@/server/settings";
import { jobSeekingCutoff } from "@/server/candidates/interest";
import { notPlatformUser } from "@/server/recruiting/platform";
import { TrendChart } from "./_components/trend-chart";
import { ToneBadge } from "./_components/ui";

export const metadata = { title: "Tổng quan" };
export const dynamic = "force-dynamic";

const SUBJECT_THRESHOLD = 100_000;

async function dailyCounts(table: "User" | "CvDocument", since: Date) {
  const rows =
    table === "User"
      ? await db.$queryRaw<Array<{ d: string; c: bigint }>>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS d, count(*) AS c
          FROM "User" WHERE "createdAt" >= ${since} GROUP BY d`
      : await db.$queryRaw<Array<{ d: string; c: bigint }>>`
          SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD') AS d, count(*) AS c
          FROM "CvDocument" WHERE "createdAt" >= ${since} GROUP BY d`;
  return new Map(rows.map((r) => [r.d, Number(r.c)]));
}

const ACTION_LABELS: Record<string, string> = {
  "user.signup": "Người dùng mới đăng ký",
  "candidate.delete": "Xoá người dùng",
  "candidate.export": "Xuất dữ liệu người dùng",
  "candidate.tag": "Gắn thẻ người dùng",
  "candidate.lock": "Khoá tài khoản",
  "privacy.erase.done": "Hoàn tất xoá dữ liệu",
  "privacy.export": "Ứng viên tải dữ liệu",
  "legal.publish": "Công bố chính sách",
  "settings.update": "Cập nhật cài đặt",
  "admin.invite": "Mời quản trị viên",
  "field.create": "Thêm lĩnh vực",
  "field.delete": "Xoá lĩnh vực",
};

/** Nút chính của trang theo việc hay làm nhất của từng vai trò: lấy mục đầu tiên mà vai trò có quyền. */
const MAIN_ACTIONS: Array<{ need: Permission; href: string; label: string; icon: typeof UserMultipleIcon }> = [
  { need: "candidates.view", href: "/admin/nguoi-dung", label: "Xem người dùng", icon: UserMultipleIcon },
  { need: "jobs.moderate", href: "/admin/tin-tuyen-dung", label: "Duyệt tin tuyển dụng", icon: Briefcase01Icon },
  {
    need: "referrals.payout",
    href: "/admin/cong-tac-vien?tab=rut-tien",
    label: "Xem yêu cầu rút tiền",
    icon: UserMultipleIcon,
  },
  { need: "content.manage", href: "/admin/cam-nang", label: "Soạn cẩm nang", icon: BookEditIcon },
];

export default async function AdminDashboard() {
  const viewer = await requireAdmin("dashboard.view");
  const now = new Date();
  const d7 = addDays(now, -7);
  const d30 = startOfVnDay(addDays(now, -29));
  const today = startOfVnDay(now);
  const in3 = addDays(now, 3);
  const active = { status: { in: ["ACTIVE" as const, "LOCKED" as const] }, ...notPlatformUser() };

  const [
    total,
    candidates,
    new7,
    cv7,
    consenting,
    openDsr,
    subjects,
    aiCost,
    providers,
    channels,
    pending,
    recent,
    signups,
    cvs,
    member,
    seeking,
  ] = await Promise.all([
    db.user.count({ where: active }),
    db.user.count({ where: { ...active, roles: { some: { role: "CANDIDATE" } } } }),
    db.user.count({ where: { ...active, createdAt: { gte: d7 } } }),
    db.cvDocument.count({ where: { createdAt: { gte: d7 } } }),
    db.user.count({ where: { ...active, OR: [{ marketingEmail: true }, { marketingZns: true }] } }),
    db.dataSubjectRequest.findMany({
      where: { status: { in: OPEN_DSR } },
      select: { dueAt: true, extendedDueAt: true, acknowledgedAt: true, acknowledgeDue: true },
    }),
    // Đếm ở DB (groupBy sẽ kéo toàn bộ subjectRef về bộ nhớ - tới hàng trăm nghìn dòng)
    db.$queryRaw<Array<{ c: bigint }>>`SELECT count(DISTINCT "subjectRef") AS c FROM "ConsentRecord"`.then((r) =>
      Number(r[0]?.c ?? 0),
    ),
    db.aiCallLog.aggregate({ where: { createdAt: { gte: today } }, _sum: { cost: true } }),
    db.aiProvider.count({ where: { enabled: true } }),
    db.emailChannel.count({ where: { enabled: true } }),
    Promise.all([
      db.fieldCategory.count({ where: { status: "PENDING" } }),
      db.school.count({ where: { status: "PENDING" } }),
      db.skillCatalog.count({ where: { status: "PENDING" } }),
    ]).then((a) => a.reduce((s, n) => s + n, 0)),
    db.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 8 }),
    dailyCounts("User", d30),
    dailyCounts("CvDocument", d30),
    db.adminMember.findUnique({ where: { userId: viewer.id } }),
    // Đang tìm việc = tra cứu qua Kết nối AI trong mcp.jobSeekingDays ngày
    getSetting("mcp").then((m) =>
      m.enabled && can(viewer.admin.role, "mcp.view")
        ? db.user.count({ where: { ...active, jobSeekingAt: { gte: jobSeekingCutoff(m.jobSeekingDays, now) } } })
        : null,
    ),
  ]);

  const overdue = openDsr.filter((r) => (r.extendedDueAt ?? r.dueAt) < now).length;
  const dueSoon = openDsr.filter((r) => {
    const due = r.extendedDueAt ?? r.dueAt;
    return due >= now && due <= in3;
  }).length;
  const ackLate = openDsr.filter((r) => !r.acknowledgedAt && r.acknowledgeDue < now).length;

  const points = Array.from({ length: 30 }, (_, i) => {
    const day = vnDay(addDays(d30, i));
    return { date: `${day}T00:00:00+07:00`, values: [signups.get(day) ?? 0, cvs.get(day) ?? 0] };
  });

  // `need` = quyền mở được trang đích: vai trò không xử lý được thì không hiện
  const alerts: Array<{ text: string; href: string; tone: "warning" | "danger"; need: Permission }> = [];
  if (!member?.totpEnabled)
    alerts.push({
      text: "Bạn chưa bật xác thực 2 bước - cần cho mọi thao tác nhạy cảm (xoá, gửi chiến dịch, chi tiền).",
      href: "/admin/tai-khoan",
      need: "dashboard.view",
      tone: "warning",
    });
  if (overdue)
    alerts.push({
      text: `${overdue} yêu cầu dữ liệu đã quá hạn theo NĐ 356.`,
      href: "/admin/yeu-cau-du-lieu",
      need: "dsr.manage",
      tone: "danger",
    });
  if (ackLate)
    alerts.push({
      text: `${ackLate} yêu cầu chưa được phản hồi trong 2 ngày làm việc.`,
      href: "/admin/yeu-cau-du-lieu",
      need: "dsr.manage",
      tone: "danger",
    });
  if (!providers)
    alerts.push({
      text: "Chưa có nhà cung cấp AI nào đang bật - ứng viên không tạo được CV.",
      href: "/admin/ai",
      need: "ai.config",
      tone: "danger",
    });
  if (!channels)
    alerts.push({
      text: "Chưa cấu hình kênh gửi email - tin giao dịch sẽ không được gửi.",
      href: "/admin/kenh-gui",
      need: "messaging.config",
      tone: "warning",
    });
  if (pending)
    alerts.push({
      text: `${pending} mục danh mục do ứng viên đề xuất đang chờ duyệt.`,
      href: "/admin/danh-muc?tab=cho-duyet",
      need: "catalog.manage",
      tone: "warning",
    });
  if (subjects >= SUBJECT_THRESHOLD * 0.8)
    alerts.push({
      text: "Số chủ thể dữ liệu sắp chạm ngưỡng 100.000 - cần chuẩn bị hồ sơ đánh giá tác động (NĐ 356).",
      href: "/admin/cai-dat",
      need: "settings.manage",
      tone: "warning",
    });

  const warnings = alerts.filter((a) => can(viewer.admin.role, a.need));
  const main = MAIN_ACTIONS.find((a) => can(viewer.admin.role, a.need));

  return (
    <>
      <PageHeader
        title="Tổng quan"
        description="Tình hình người dùng, CV và tuân thủ dữ liệu hôm nay."
        action={
          main ? (
            <PrimaryLink href={main.href} icon={main.icon}>
              {main.label}
            </PrimaryLink>
          ) : undefined
        }
      />
      <KpiGrid>
        <KpiCard
          label="Tổng người dùng"
          value={formatNumber(total)}
          hint={`${formatNumber(candidates)} ứng viên · +${formatNumber(new7)} trong 7 ngày${seeking ? ` · ${formatNumber(seeking)} đang tìm việc` : ""}`}
          tone={new7 ? "success" : "default"}
        />
        <KpiCard
          label="CV đã tạo · 7 ngày"
          value={formatNumber(cv7)}
          hint={candidates ? `${formatNumber(cv7 / candidates, 1)} CV/ứng viên` : "Chưa có ứng viên"}
        />
        <KpiCard
          label="Đồng ý nhận tin"
          value={formatPercent(total ? consenting / total : 0)}
          hint={`${formatNumber(consenting)} người · email hoặc ZNS`}
        />
        <KpiCard
          label="Yêu cầu dữ liệu đang mở"
          value={formatNumber(openDsr.length)}
          hint={
            overdue ? `${overdue} quá hạn` : dueSoon ? `${dueSoon} đến hạn trong 3 ngày` : "Không có yêu cầu sắp hạn"
          }
          tone={overdue ? "danger" : dueSoon ? "warning" : "default"}
        />
      </KpiGrid>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Panel title="Đăng ký và CV · 30 ngày" description="Theo ngày, giờ Việt Nam.">
          <TrendChart series={[{ name: "Đăng ký mới" }, { name: "CV đã tạo" }]} points={points} />
        </Panel>
        <div className="flex flex-col gap-6">
          <Panel title="Cần chú ý">
            {warnings.length ? (
              <ul className="flex flex-col gap-2">
                {warnings.map((w) => (
                  <li key={w.text}>
                    <Link href={w.href} className="flex items-start gap-3 rounded-xl p-2 text-sm hover:bg-muted">
                      <Icon
                        icon={Alert02Icon}
                        size={18}
                        className={w.tone === "danger" ? "mt-0.5 text-destructive" : "mt-0.5 text-warning-foreground"}
                      />
                      <span className="flex-1">{w.text}</span>
                      <Icon icon={ArrowRight01Icon} className="mt-0.5 text-muted-foreground" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="flex items-center gap-2 text-sm text-success-foreground">
                <Icon icon={CheckmarkCircle02Icon} size={18} /> Mọi thứ đều ổn.
              </p>
            )}
          </Panel>
          <div className="grid grid-cols-2 gap-4">
            <KpiCard
              label="Chủ thể dữ liệu tích luỹ"
              value={formatNumber(subjects)}
              hint={`${formatPercent(subjects / SUBJECT_THRESHOLD)} ngưỡng 100.000`}
              tone={subjects >= SUBJECT_THRESHOLD * 0.8 ? "warning" : "default"}
            />
            <KpiCard
              label="Chi phí AI hôm nay"
              value={formatCurrency(aiCost._sum.cost ?? 0)}
              hint={`${providers} nhà cung cấp đang bật`}
            />
          </div>
        </div>
      </div>

      <Panel
        title="Hoạt động gần đây"
        actions={
          can(viewer.admin.role, "audit.view") ? (
            <Link href="/admin/nhat-ky" className="text-sm font-semibold text-primary">
              Xem nhật ký
            </Link>
          ) : null
        }
      >
        {recent.length ? (
          <ul className="flex flex-col divide-y">
            {recent.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <span className="flex items-center gap-2">
                  <ToneBadge tone="neutral" className="font-mono">
                    {r.action}
                  </ToneBadge>
                  {ACTION_LABELS[r.action] ?? null}
                </span>
                <span className="text-muted-foreground">{formatRelative(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Chưa có hoạt động" description="Các thao tác trên hệ thống sẽ xuất hiện ở đây." />
        )}
      </Panel>
    </>
  );
}
